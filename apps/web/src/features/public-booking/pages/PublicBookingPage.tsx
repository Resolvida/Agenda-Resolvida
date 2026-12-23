import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Dumbbell,
  Lock,
  RefreshCw,
  Scissors,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { cn } from '@/shared/lib/utils';
import { assetUrl } from '@/shared/lib/http';
import { errorCode, errorMessage } from '@/shared/lib/errors';
import { digitsOnly, formatPhone, isValidPhone } from '@/shared/lib/phone';
import { isDemoSlug } from '@/features/demo/demo';
import { BookingStepper, type BookingStep } from '../components/BookingStepper';
import { ServiceStep } from '../components/ServiceStep';
import { TimeStep } from '../components/TimeStep';
import { ConfirmStep } from '../components/ConfirmStep';
import { MyAppointmentsDialog } from '../components/MyAppointmentsDialog';
import { useAvailability, usePublicBookingMutations, usePublicPage } from '../hooks/usePublicBooking';
import { getThemeStyle } from '../lib/theme';
import { buildWhatsappConfirmation } from '../lib/whatsappMessage';
import { saveBooking } from '../lib/manageTokens';

export const PublicBookingPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isEmbedded = searchParams.has('embed');
  const isDemo = slug ? isDemoSlug(slug) : false;

  const pageQuery = usePublicPage(slug);
  const page = pageQuery.data;
  const tenant = page?.tenant;
  const canBook = page?.canBook === true;
  const isDayMode = tenant?.settings.bookingMode === 'day';
  const { book } = usePublicBookingMutations(slug ?? '');

  const [logoFailed, setLogoFailed] = useState(false);
  const [logoIsWide, setLogoIsWide] = useState(false);
  const logoUrl = assetUrl(tenant?.logoUrl);
  const hasTenantLogo = Boolean(logoUrl) && !logoFailed;

  // Form State
  const [step, setStep] = useState<BookingStep>('service');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedProId, setSelectedProId] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedTime, setSelectedTime] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [isBooked, setIsBooked] = useState(false);
  const bookedTimeoutRef = useRef<number | null>(null);
  const whatsappTimeoutRef = useRef<number | null>(null);

  const tenantServices = useMemo(
    () => (page?.services ?? []).filter((service) => service.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [page?.services],
  );
  const tenantPros = useMemo(() => (page?.professionals ?? []).filter((p) => p.active), [page?.professionals]);
  const selectedService = tenantServices.find((service) => service.id === selectedServiceId) ?? null;
  const selectedProfessionalName = tenantPros.find((professional) => professional.id === selectedProId)?.name;
  const selectablePros = tenant?.segment === 'gym' ? [] : tenantPros;

  const dateStr = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : undefined;
  const availabilityQuery = useAvailability(slug, {
    date: dateStr,
    serviceId: selectedService?.id,
    professionalId: selectedProId || undefined,
    enabled: canBook,
  });
  const availability = availabilityQuery.data;
  const availableSlots = useMemo(
    () => (availability?.mode === 'time' ? availability.slots : []),
    [availability],
  );
  const dayRemaining = availability?.mode === 'day' ? availability.remaining : null;
  const availabilityLoading = availabilityQuery.isFetching;
  const availabilityError = availabilityQuery.isError
    ? isDayMode ? 'Não foi possível consultar a disponibilidade do dia.' : 'Não foi possível consultar os horários disponíveis.'
    : null;
  const submitting = book.isPending;

  const bookingDays = useMemo(() => {
    if (!tenant) return [];
    const days: Date[] = [];
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    for (let offset = 0; offset < 30 && days.length < 7; offset += 1) {
      const date = new Date(cursor);
      date.setDate(cursor.getDate() + offset);
      if (tenant.settings.openWeekdays.includes(date.getDay())) days.push(date);
    }
    return days;
  }, [tenant]);

  useEffect(() => {
    setLogoFailed(false);
    setLogoIsWide(false);
  }, [tenant?.logoUrl]);

  // Quando há apenas um serviço, ele já vem selecionado.
  useEffect(() => {
    if (!tenant || selectedServiceId) return;
    const firstService = tenantServices[0];
    if (tenantServices.length === 1 && firstService) setSelectedServiceId(firstService.id);
  }, [selectedServiceId, tenant, tenantServices]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      document.getElementById('booking-step-title')?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [step]);

  // Este efeito precisa ficar antes de qualquer retorno antecipado (hooks na mesma ordem).
  useEffect(() => {
    return () => {
      if (bookedTimeoutRef.current !== null) window.clearTimeout(bookedTimeoutRef.current);
      if (whatsappTimeoutRef.current !== null) window.clearTimeout(whatsappTimeoutRef.current);
    };
  }, []);

  if (pageQuery.isPending) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-muted/30">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        <span className="sr-only">Carregando agenda…</span>
      </div>
    );
  }

  if (!tenant) {
    const notFound = errorCode(pageQuery.error) === 'NOT_FOUND';
    return (
      <div className="min-h-screen bg-muted/20 flex flex-col items-center justify-center p-4">
        <Card className="max-w-md w-full text-center p-8 space-y-4">
          <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Estabelecimento Não Encontrado</CardTitle>
          <CardDescription>
            {notFound
              ? <>O link <span className="font-mono text-foreground font-semibold">/{slug}</span> não corresponde a nenhum negócio cadastrado.</>
              : 'Não foi possível verificar esta página agora. Tente novamente em instantes.'}
          </CardDescription>
          <Button asChild className="w-full">
            <Link to="/">Voltar à Página Inicial</Link>
          </Button>
        </Card>
      </div>
    );
  }

  let logoBoxClassName = 'h-10 w-10 bg-primary/10 text-primary-ink sm:h-12 sm:w-12';
  if (hasTenantLogo) {
    logoBoxClassName = logoIsWide
      ? 'h-20 w-32 border border-border bg-background sm:h-24 sm:w-44'
      : 'h-20 w-20 border border-border bg-background sm:h-24 sm:w-24 lg:h-28 lg:w-28';
  }

  const canContinueTime = Boolean(selectedDate)
    && (isDayMode ? dayRemaining !== null && dayRemaining > 0 : Boolean(selectedTime))
    && !availabilityLoading
    && !availabilityError;

  const stepDescription = step === 'service'
    ? 'Escolha o serviço, selecione a data e confirme em três passos. Sem login ou senha.'
    : step === 'time'
    ? 'Confira a disponibilidade real e escolha quando deseja ser atendido.'
    : 'Preencha seus dados e finalize a reserva com o estabelecimento.';

  const handleServiceSelect = (id: string) => {
    if (id === selectedServiceId) return;
    setSelectedServiceId(id);
    setSelectedProId('');
    setSelectedDate(undefined);
    setSelectedTime('');
    setShowCalendar(false);
  };

  const handleProfessionalChange = (id: string) => {
    const nextId = id === 'any' ? '' : id;
    if (nextId === selectedProId) return;
    setSelectedProId(nextId);
    setSelectedTime('');
  };

  const handleDateSelect = (date: Date) => {
    const nextDate = new Date(date);
    nextDate.setHours(0, 0, 0, 0);
    setSelectedDate(nextDate);
    setSelectedTime('');
  };

  const handleGoToTime = () => {
    if (!selectedService) {
      toast.error('Selecione um serviço para continuar.');
      return;
    }
    setStep('time');
  };

  const handleGoToConfirm = () => {
    if (!selectedService || !selectedDate) {
      toast.error('Escolha o serviço e a data desejada.');
      return;
    }
    if (isDayMode) {
      if (dayRemaining === null) {
        toast.error('Ainda estamos consultando a disponibilidade. Tente novamente em instantes.');
        return;
      }
      if (dayRemaining <= 0) {
        toast.error('Este dia está lotado. Escolha outra data.');
        return;
      }
    } else if (!selectedTime) {
      toast.error('Escolha um horário disponível.');
      return;
    }
    setStep('confirm');
  };

  const validateClient = () => {
    const name = clientName.trim();
    const nameParts = name.split(/\s+/).filter(Boolean);
    const nameIsValid = name.length >= 3 && name.length <= 100 && nameParts.length >= 2;
    const phoneIsValid = isValidPhone(clientPhone);

    setNameError(nameIsValid ? null : 'Informe seu nome completo (nome e sobrenome).');
    setPhoneError(phoneIsValid ? null : 'Informe um telefone válido com DDD (10 ou 11 dígitos).');
    return nameIsValid && phoneIsValid;
  };

  const handleBooking = async () => {
    if (isBooked || submitting) return;
    if (!canBook) {
      toast.error('O período gratuito desta agenda terminou. O proprietário precisa escolher um plano.');
      return;
    }
    if (!validateClient()) return;
    if (!selectedService || !selectedDate) {
      toast.error('Revise o serviço e a data do agendamento.');
      return;
    }
    if (isDayMode ? dayRemaining === null || dayRemaining <= 0 : !selectedTime) {
      toast.error(isDayMode ? 'Este dia não está mais disponível. Escolha outra data.' : 'Escolha um horário disponível.');
      setStep('time');
      return;
    }

    // O servidor define nome e preço do serviço; o cliente envia só ids, dados pessoais e data/hora.
    let result;
    try {
      result = await book.mutateAsync({
        serviceId: selectedService.id,
        professionalId: selectedProId || undefined,
        name: clientName.trim(),
        phone: digitsOnly(clientPhone),
        date: format(selectedDate, 'yyyy-MM-dd'),
        time: isDayMode ? undefined : selectedTime,
      });
    } catch (error) {
      if (['SLOT_TAKEN', 'INVALID_SLOT'].includes(errorCode(error) ?? '')) {
        setStep('time');
        setSelectedTime('');
      }
      toast.error(errorMessage(error, 'Não foi possível concluir o agendamento. Tente novamente.'));
      return;
    }

    saveBooking(tenant.slug, result.manageToken);

    const whatsappUrl = buildWhatsappConfirmation({
      tenantName: tenant.name,
      tenantPhone: tenant.phone,
      clientName: clientName.trim(),
      serviceName: selectedService.name,
      price: selectedService.price,
      date: selectedDate,
      time: selectedTime,
      professionalName: selectedProId ? selectedProfessionalName : undefined,
      isDayMode,
    });

    setIsBooked(true);
    toast.success('Agendamento realizado com sucesso!');

    if (bookedTimeoutRef.current !== null) window.clearTimeout(bookedTimeoutRef.current);
    bookedTimeoutRef.current = window.setTimeout(() => {
      setIsBooked(false);
      bookedTimeoutRef.current = null;
    }, 10000);

    if (whatsappTimeoutRef.current !== null) window.clearTimeout(whatsappTimeoutRef.current);
    whatsappTimeoutRef.current = window.setTimeout(() => {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      whatsappTimeoutRef.current = null;
    }, 1400);
  };

  const resetBooking = () => {
    if (bookedTimeoutRef.current !== null) window.clearTimeout(bookedTimeoutRef.current);
    if (whatsappTimeoutRef.current !== null) window.clearTimeout(whatsappTimeoutRef.current);
    bookedTimeoutRef.current = null;
    whatsappTimeoutRef.current = null;

    setIsBooked(false);
    setStep('service');
    setClientName('');
    setClientPhone('');
    setNameError(null);
    setPhoneError(null);
    setSelectedServiceId(tenantServices.length === 1 ? tenantServices[0].id : '');
    setSelectedProId('');
    setSelectedDate(undefined);
    setSelectedTime('');
    setShowCalendar(false);
  };

  return (
    <div
      className={cn(
        'public-booking min-h-screen bg-muted/25 text-foreground',
        isEmbedded ? 'pb-4' : 'pb-16',
      )}
      data-site-style={tenant.siteStyle ?? 'warm'}
      style={getThemeStyle(tenant.primaryColor ?? '#e54878', tenant.siteStyle ?? 'warm')}
    >
      {/* Dynamic Header */}
      <header className="border-b border-border/70 bg-card">
        <div className={cn('container relative mx-auto max-w-xl px-4', isEmbedded ? 'py-4' : 'py-6')}>
          {!isEmbedded && (
            <Link
              to={isDemo ? `/demo/admin/${tenant.slug}` : '/admin'}
              title="Acessar Painel Administrativo"
              aria-label="Acessar painel administrativo"
              className="absolute right-3 top-3 p-2 text-muted-foreground/50 transition-colors hover:text-foreground"
            >
              <Lock className="h-3.5 w-3.5" />
            </Link>
          )}

          <div className="flex flex-col items-center space-y-2 text-center">
            <div
              className={cn(
                'flex items-center justify-center overflow-hidden rounded-2xl font-bold',
                logoBoxClassName,
              )}
            >
              {hasTenantLogo ? (
                <img
                  src={logoUrl ?? ''}
                  alt={`Logo de ${tenant.name}`}
                  width={160}
                  height={160}
                  className="h-full w-full object-contain p-1 sm:p-1.5"
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  onLoad={(event) => {
                    const image = event.currentTarget;
                    setLogoIsWide(image.naturalWidth / image.naturalHeight > 1.4);
                  }}
                  onError={() => setLogoFailed(true)}
                />
              ) : tenant.segment === 'barbershop' ? (
                <Scissors className="h-7 w-7 sm:h-8 sm:w-8" />
              ) : tenant.segment === 'gym' ? (
                <Dumbbell className="h-7 w-7 sm:h-8 sm:w-8" />
              ) : (
                <Sparkles className="h-7 w-7 sm:h-8 sm:w-8" />
              )}
            </div>

            <h1 className={`text-2xl font-extrabold tracking-tight text-foreground ${tenant.siteStyle === 'bold' ? 'uppercase' : ''}`}>
              {tenant.name}
            </h1>

            {tenant.bio && <p className="text-xs text-muted-foreground max-w-sm">{tenant.bio}</p>}

            <div className="flex items-center gap-2 pt-1">
              <Badge variant="outline" className="border-primary/30 bg-primary/5 text-[10px] font-semibold uppercase tracking-wider text-primary-ink">
                {tenant.segment === 'barbershop' ? 'Barbearia & Salão' : tenant.segment === 'gym' ? 'Academia & Aulas' : 'Estética & Beleza'}
              </Badge>
              {tenant.address && <span className="text-[11px] text-muted-foreground">· {tenant.address}</span>}
            </div>
          </div>
        </div>
      </header>

      {/* Main Booking Container */}
      <main className="container mx-auto px-4 pt-6 max-w-xl">
        <Card className="relative overflow-hidden border-border/70 shadow-sm">
          <CardHeader className="pb-3 text-center">
            <h2 className="flex items-center justify-center gap-2 text-xl font-semibold leading-none tracking-tight">
              <CalendarIcon className="h-5 w-5 text-primary-ink" aria-hidden="true" />
              Agende seu Horário
            </h2>
            <CardDescription className="text-xs">{stepDescription}</CardDescription>
          </CardHeader>

          <BookingStepper current={step} onNavigate={(target) => setStep(target)} />

          <CardContent className="space-y-5 pt-5">
            {!canBook && (
              <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                O período gratuito desta agenda terminou. Novos agendamentos estão temporariamente indisponíveis.
              </div>
            )}

            {step === 'service' && (
              <ServiceStep
                services={tenantServices}
                selectedId={selectedServiceId}
                segment={tenant.segment}
                onSelect={handleServiceSelect}
                onContinue={handleGoToTime}
              />
            )}

            {step !== 'service' && !selectedService && (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                Selecione um serviço para continuar.
                <Button type="button" variant="outline" size="sm" className="mt-3 h-9" onClick={() => setStep('service')}>
                  Voltar aos serviços
                </Button>
              </div>
            )}

            {step === 'time' && selectedService && (
              <TimeStep
                service={selectedService}
                days={bookingDays}
                selectedDate={selectedDate}
                onSelectDate={handleDateSelect}
                showCalendar={showCalendar}
                onToggleCalendar={() => setShowCalendar((value) => !value)}
                openWeekdays={tenant.settings.openWeekdays}
                isDayMode={isDayMode}
                professionals={selectablePros}
                selectedProId={selectedProId}
                onSelectProfessional={handleProfessionalChange}
                slots={availableSlots}
                dayRemaining={dayRemaining}
                availabilityLoading={availabilityLoading}
                availabilityError={availabilityError}
                onRetryAvailability={() => void availabilityQuery.refetch()}
                selectedTime={selectedTime}
                onSelectTime={setSelectedTime}
                canContinue={canContinueTime}
                onBack={() => setStep('service')}
                onContinue={handleGoToConfirm}
              />
            )}

            {step === 'confirm' && selectedService && selectedDate && (
              <ConfirmStep
                tenantName={tenant.name}
                service={selectedService}
                selectedDate={selectedDate}
                selectedTime={selectedTime}
                isDayMode={isDayMode}
                professionalName={selectedProfessionalName}
                clientName={clientName}
                clientPhone={clientPhone}
                nameError={nameError}
                phoneError={phoneError}
                submitting={submitting}
                canBook={canBook}
                onNameChange={(value) => {
                  setClientName(value);
                  if (nameError) setNameError(null);
                }}
                onPhoneChange={(value) => {
                  setClientPhone(formatPhone(value));
                  if (phoneError) setPhoneError(null);
                }}
                onBack={() => setStep('time')}
                onConfirm={handleBooking}
              />
            )}

            <div className="text-center pt-1">
              <MyAppointmentsDialog slug={tenant.slug} isDayMode={isDayMode} />
            </div>
          </CardContent>

          {isBooked && selectedService && selectedDate && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-10 flex items-center justify-center bg-card/95 p-6 backdrop-blur-sm animate-in fade-in zoom-in-95 duration-300"
            >
              <div className="w-full max-w-sm space-y-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary-ink shadow-sm animate-in zoom-in-50 duration-500">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div className="space-y-1">
                  <p className="text-xl font-bold text-foreground">Agendamento confirmado!</p>
                  <p className="text-sm text-muted-foreground">
                    Sua reserva foi realizada com sucesso.
                  </p>
                </div>
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground space-y-1">
                  <p className="font-semibold text-foreground">{selectedService.name}</p>
                  <p>
                    {format(selectedDate, 'dd/MM/yyyy', { locale: ptBR })}
                    {isDayMode ? ' (dia inteiro)' : selectedTime ? ` às ${selectedTime}` : ''}
                  </p>
                  <p className="font-medium text-foreground">{clientName.trim()}</p>
                </div>
                <p className="text-xs text-muted-foreground">Abrindo o WhatsApp…</p>
                <Button type="button" variant="outline" className="h-10 w-full gap-2 text-xs" onClick={resetBooking}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Fazer novo agendamento
                </Button>
              </div>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
};

export default PublicBookingPage;
