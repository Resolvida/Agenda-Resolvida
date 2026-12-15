import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useSaas } from '@/contexts/SaasContext';
import { isDemoTenant } from '@/lib/demo';
import { SiteStyle } from '@/types/saas';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { digitsOnly, formatPhone, isValidPhone } from '@/lib/phone';
import { BookingStepper, type BookingStep } from '@/components/public-booking/BookingStepper';
import { ServiceStep } from '@/components/public-booking/ServiceStep';
import { TimeStep } from '@/components/public-booking/TimeStep';
import { ConfirmStep } from '@/components/public-booking/ConfirmStep';

const hexToHsl = (hex: string) => {
  const normalized = hex.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(normalized)) return '43 74% 49%';

  const [red, green, blue] = [0, 2, 4].map((index) =>
    parseInt(normalized.slice(index, index + 2), 16) / 255
  );
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue /= 6;
  }

  return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
};

const getThemeStyle = (color: string, style: SiteStyle): React.CSSProperties => {
  const channels = color.match(/[\da-f]{2}/gi)?.map((channel) => parseInt(channel, 16) / 255) ?? [];
  const luminance = channels.length === 3
    ? channels.reduce((sum, channel, index) => {
        const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][index];
      }, 0)
    : 0;
  const primary = hexToHsl(color);
  const [primaryHue, primarySaturation, primaryLightness] = primary.split(' ');
  const inkLightness = Math.min(parseFloat(primaryLightness), 30);
  const primaryInk = `${primaryHue} ${primarySaturation} ${inkLightness}%`;
  const foreground = luminance > 0.4 ? '40 15% 15%' : '0 0% 100%';

  return {
    '--primary': primary,
    '--primary-foreground': foreground,
    '--primary-ink': primaryInk,
    '--accent': primary,
    '--accent-foreground': foreground,
    '--ring': primary,
    '--sidebar-primary': primary,
    '--sidebar-primary-foreground': foreground,
    '--sidebar-ring': primary,
    '--radius': style === 'clean' ? '0.5rem' : style === 'bold' ? '0.75rem' : '1.25rem',
    ...(style === 'warm' ? {
      '--background': '36 50% 97%',
      '--muted': '34 35% 93%',
      '--border': '34 25% 86%',
      '--input': '34 25% 86%',
    } : {}),
  } as React.CSSProperties;
};

export const PublicBooking = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isEmbedded = searchParams.has('embed');
  const {
    getTenantBySlug,
    setCurrentTenant,
    services: allServices,
    professionals: allPros,
    appointments,
    loadPublicTenantPage,
    findPublicAppointments,
    changePublicAppointment,
    bookAppointment,
    cancelAppointment,
    getAvailableSlots,
    getRemoteAvailableSlots,
    getDayAvailability,
  } = useSaas();

  const localTenant = slug ? getTenantBySlug(slug) : undefined;
  const [remoteWorkspace, setRemoteWorkspace] = useState<Awaited<ReturnType<typeof loadPublicTenantPage>>>(null);
  const [remotePageLoading, setRemotePageLoading] = useState(true);
  const [remotePageError, setRemotePageError] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [logoIsWide, setLogoIsWide] = useState(false);
  const [remoteSlots, setRemoteSlots] = useState<{ time: string; remainingCapacity: number }[]>([]);
  const [dayRemaining, setDayRemaining] = useState<number | null>(null);
  const [dayVersion, setDayVersion] = useState(0);
  const [slotVersion, setSlotVersion] = useState(0);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [dayLoading, setDayLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [remoteAppointments, setRemoteAppointments] = useState<Awaited<ReturnType<typeof findPublicAppointments>>>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const tenant = remoteWorkspace?.tenant ?? localTenant;
  const isRemoteTenant = remoteWorkspace !== null;
  const remoteCanBook = !isRemoteTenant || remoteWorkspace?.canBook === true;
  const isDayMode = tenant?.settings.booking_mode === 'day';
  const hasTenantLogo = Boolean(tenant?.logo_url) && !logoFailed;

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
  const [submitting, setSubmitting] = useState(false);
  const [isBooked, setIsBooked] = useState(false);
  const bookedTimeoutRef = useRef<number | null>(null);
  const whatsappTimeoutRef = useRef<number | null>(null);

  // My Appointments Lookup State
  const [lookupPhone, setLookupPhone] = useState('');
  const [isLookupOpen, setIsLookupOpen] = useState(false);

  const tenantServices = useMemo(() => {
    const source = isRemoteTenant && remoteWorkspace?.tenant.id === tenant?.id
      ? remoteWorkspace.services
      : allServices.filter((service) => service.tenant_id === tenant?.id);
    return source.filter((service) => service.active).sort((a, b) => a.sort_order - b.sort_order);
  }, [allServices, isRemoteTenant, remoteWorkspace, tenant?.id]);
  const tenantPros = useMemo(() => {
    const source = isRemoteTenant && remoteWorkspace?.tenant.id === tenant?.id
      ? remoteWorkspace.professionals
      : allPros.filter((professional) => professional.tenant_id === tenant?.id);
    return source.filter((professional) => professional.active);
  }, [allPros, isRemoteTenant, remoteWorkspace, tenant?.id]);
  const selectedService = tenantServices.find((service) => service.id === selectedServiceId) ?? null;
  const selectedProfessionalName = tenantPros.find((professional) => professional.id === selectedProId)?.name;
  const selectablePros = tenant?.segment === 'gym' ? [] : tenantPros;

  const bookingDays = useMemo(() => {
    if (!tenant) return [];
    const days: Date[] = [];
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    for (let offset = 0; offset < 30 && days.length < 7; offset += 1) {
      const date = new Date(cursor);
      date.setDate(cursor.getDate() + offset);
      if (tenant.settings.open_weekdays.includes(date.getDay())) days.push(date);
    }
    return days;
  }, [tenant]);

  useEffect(() => {
    setLogoFailed(false);
    setLogoIsWide(false);
  }, [tenant?.logo_url]);

  useEffect(() => {
    if (!slug) {
      setRemotePageLoading(false);
      return;
    }

    if (localTenant && isDemoTenant(localTenant)) {
      setRemoteWorkspace(null);
      setRemotePageError(false);
      setRemotePageLoading(false);
      return;
    }

    let active = true;
    setRemotePageLoading(true);
    loadPublicTenantPage(slug)
      .then((workspace) => {
        if (active) {
          setRemoteWorkspace(workspace);
          setRemotePageError(false);
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to load public tenant page:', error);
        if (active) setRemotePageError(true);
      })
      .finally(() => {
        if (active) setRemotePageLoading(false);
      });
    return () => { active = false; };
  }, [slug, loadPublicTenantPage, localTenant?.id]);

  // Quando há apenas um serviço, ele já vem selecionado.
  useEffect(() => {
    if (!tenant || selectedServiceId) return;
    const firstService = tenantServices[0];
    if (tenantServices.length === 1 && firstService) setSelectedServiceId(firstService.id);
  }, [selectedServiceId, tenant, tenantServices]);

  useEffect(() => {
    if (isDayMode || !isRemoteTenant || !tenant || !selectedDate || !selectedService || !remoteCanBook) {
      setRemoteSlots([]);
      setSlotsLoading(false);
      return;
    }
    let active = true;
    setSlotsLoading(true);
    setAvailabilityError(null);
    getRemoteAvailableSlots({
      tenantId: tenant.id,
      date: selectedDate,
      serviceId: selectedService.id,
      maxCapacity: selectedService.max_capacity,
      settings: tenant.settings,
      professionalId: selectedProId || undefined,
    }).then((slots) => {
      if (active) setRemoteSlots(slots);
    }).catch((error: unknown) => {
      console.error('Unable to load available slots:', error);
      if (active) {
        setRemoteSlots([]);
        setAvailabilityError('Não foi possível consultar os horários disponíveis.');
      }
    }).finally(() => {
      if (active) setSlotsLoading(false);
    });
    return () => { active = false; };
  }, [getRemoteAvailableSlots, isDayMode, isRemoteTenant, remoteCanBook, selectedDate, selectedProId, selectedService, slotVersion, tenant]);

  useEffect(() => {
    if (!isDayMode || !tenant || !selectedDate || !selectedService || !remoteCanBook) {
      setDayRemaining(null);
      setDayLoading(false);
      return;
    }
    let active = true;
    setDayLoading(true);
    setAvailabilityError(null);
    getDayAvailability({
      tenantId: tenant.id,
      date: selectedDate,
      serviceId: selectedService.id,
      maxCapacity: selectedService.max_capacity,
      settings: tenant.settings,
      professionalId: selectedProId || undefined,
      isRemote: isRemoteTenant,
    }).then((remaining) => {
      if (active) setDayRemaining(remaining);
    }).catch((error: unknown) => {
      console.error('Unable to load day availability:', error);
      if (active) {
        setDayRemaining(null);
        setAvailabilityError('Não foi possível consultar a disponibilidade do dia.');
      }
    }).finally(() => {
      if (active) setDayLoading(false);
    });
    return () => { active = false; };
  }, [dayVersion, getDayAvailability, isDayMode, isRemoteTenant, remoteCanBook, selectedDate, selectedProId, selectedService, tenant]);

  useEffect(() => {
    const cleanPhone = lookupPhone.replace(/\D/g, '');
    if (!isRemoteTenant || !tenant || cleanPhone.length < 8) {
      setRemoteAppointments([]);
      setLookupError(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      findPublicAppointments(tenant.id, cleanPhone)
        .then((found) => {
          if (active) {
            setRemoteAppointments(found);
            setLookupError(null);
          }
        })
        .catch((error: unknown) => {
          console.error('Unable to find public appointments:', error);
          if (active) setLookupError('Não foi possível consultar os agendamentos. Tente novamente.');
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [findPublicAppointments, isRemoteTenant, lookupPhone, tenant]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      document.getElementById('booking-step-title')?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [step]);

  // Este efeito precisa ficar antes de qualquer retorno antecipado:
  // hooks pulados em um render e chamados no seguinte geram o erro #310 do React.
  useEffect(() => {
    return () => {
      if (bookedTimeoutRef.current !== null) window.clearTimeout(bookedTimeoutRef.current);
      if (whatsappTimeoutRef.current !== null) window.clearTimeout(whatsappTimeoutRef.current);
    };
  }, []);

  if (remotePageLoading) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-muted/30">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        <span className="sr-only">Carregando agenda…</span>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="min-h-screen bg-muted/20 flex flex-col items-center justify-center p-4">
        <Card className="max-w-md w-full text-center p-8 space-y-4">
          <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Estabelecimento Não Encontrado</CardTitle>
          <CardDescription>
            {remotePageError
              ? 'Não foi possível verificar esta página agora. Tente novamente em instantes.'
              : <>O link <span className="font-mono text-foreground font-semibold">/{slug}</span> não corresponde a nenhum negócio cadastrado.</>}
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

  const availableSlots = isRemoteTenant
    ? remoteSlots
    : selectedDate
    ? getAvailableSlots({
        tenantId: tenant.id,
        date: selectedDate,
        serviceId: selectedService?.id,
        professionalId: selectedProId || undefined,
      })
    : [];

  const canContinueTime = Boolean(selectedDate)
    && (isDayMode ? dayRemaining !== null && dayRemaining > 0 : Boolean(selectedTime))
    && !slotsLoading
    && !dayLoading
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
    setAvailabilityError(null);
  };

  const handleProfessionalChange = (id: string) => {
    const nextId = id === 'any' ? '' : id;
    if (nextId === selectedProId) return;
    setSelectedProId(nextId);
    setSelectedTime('');
    setAvailabilityError(null);
    setSlotVersion((version) => version + 1);
    setDayVersion((version) => version + 1);
  };

  const handleDateSelect = (date: Date) => {
    const nextDate = new Date(date);
    nextDate.setHours(0, 0, 0, 0);
    setSelectedDate(nextDate);
    setSelectedTime('');
    setAvailabilityError(null);
    setSlotVersion((version) => version + 1);
    setDayVersion((version) => version + 1);
  };

  const handleRetryAvailability = () => {
    setAvailabilityError(null);
    setSlotVersion((version) => version + 1);
    setDayVersion((version) => version + 1);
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
    if (!remoteCanBook) {
      toast.error('O período gratuito desta agenda terminou. O proprietário precisa escolher um plano.');
      return;
    }
    if (!validateClient()) return;
    if (!selectedService || !selectedDate) {
      toast.error('Revise o serviço e a data do agendamento.');
      return;
    }
    if (isDayMode) {
      if (dayRemaining === null || dayRemaining <= 0) {
        toast.error('Este dia não está mais disponível. Escolha outra data.');
        setStep('time');
        setDayVersion((version) => version + 1);
        return;
      }
    } else if (!selectedTime) {
      toast.error('Escolha um horário disponível.');
      setStep('time');
      return;
    }

    setSubmitting(true);
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const res = await bookAppointment({
      tenantId: tenant.id,
      serviceId: selectedService.id,
      professionalId: selectedProId || undefined,
      professionalName: selectedProfessionalName,
      service: selectedService,
      clientName: clientName.trim(),
      clientPhone: digitsOnly(clientPhone),
      date: dateStr,
      time: isDayMode ? '00:00' : selectedTime,
    }).catch((error: unknown) => {
      console.error('Appointment creation failed:', error);
      return { success: false, error: 'Não foi possível concluir o agendamento. Tente novamente.' };
    });
    setSubmitting(false);

    if (!res.success) {
      const errorText = res.error || 'Erro ao realizar agendamento.';
      const hasConflict = /slot_taken|preenchido por outro cliente|lotado|conflito/i.test(errorText);
      if (hasConflict) {
        setStep('time');
        setSelectedTime('');
        setSlotVersion((version) => version + 1);
        setDayVersion((version) => version + 1);
      }
      toast.error(
        hasConflict
          ? isDayMode
            ? 'Este dia acabou de ser reservado. Escolha outra data.'
            : 'Este horário acabou de ser reservado. Escolha outro.'
          : errorText
      );
      return;
    }

    if (isDayMode) setDayVersion((version) => version + 1);

    const formattedDate = format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR });
    const proText = selectedProId ? `\n👤 Atendente: ${selectedProfessionalName}` : '';
    const scheduleLine = isDayMode
      ? `📆 Data: ${formattedDate} (dia inteiro)`
      : `📆 Data: ${formattedDate}\n⏰ Horário: ${selectedTime}`;

    const message = `✨ Agendamento Confirmado! ✨

Olá, ${clientName.trim()}!
Sua reserva foi confirmada no *${tenant.name}*!

${scheduleLine}
💛 Serviço: ${selectedService.name} (R$ ${selectedService.price.toFixed(2)})${proText}

Qualquer dúvida ou alteração, é só chamar aqui mesmo.
Te esperamos ${isDayMode ? 'no dia' : 'no horário'} marcado! 🤍`;

    const encodedMessage = encodeURIComponent(message);
    const cleanWhatsApp = tenant.phone.replace(/\D/g, '');
    const whatsappUrl = `https://wa.me/55${cleanWhatsApp.replace(/^55/, '')}?text=${encodedMessage}`;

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
    setSubmitting(false);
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
    setAvailabilityError(null);
    setSlotVersion((version) => version + 1);
    setDayVersion((version) => version + 1);
  };

  const cleanLookup = lookupPhone.replace(/\D/g, '');
  const myAppointments = cleanLookup.length >= 8
    ? isRemoteTenant
      ? remoteAppointments
      : appointments.filter(
        (appointment) => appointment.tenant_id === tenant.id
          && appointment.client_phone.includes(cleanLookup)
          && appointment.status === 'active'
      )
    : [];

  return (
    <div
      className={cn(
        'public-booking min-h-screen bg-muted/25 text-foreground',
        isEmbedded ? 'pb-4' : 'pb-16',
      )}
      data-site-style={tenant.site_style ?? 'warm'}
      style={getThemeStyle(tenant.primary_color ?? '#e54878', tenant.site_style ?? 'warm')}
    >
      {/* Dynamic Header */}
      <header className="border-b border-border/70 bg-card">
        <div className={cn('container relative mx-auto max-w-xl px-4', isEmbedded ? 'py-4' : 'py-6')}>
          {!isEmbedded && (
            <Link
              to={isRemoteTenant ? '/admin' : `/demo/admin/${tenant.slug}`}
              onClick={() => { if (!isRemoteTenant) setCurrentTenant(tenant); }}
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
                  src={tenant.logo_url ?? ''}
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

            <h1 className={`text-2xl font-extrabold tracking-tight text-foreground ${tenant.site_style === 'bold' ? 'uppercase' : ''}`}>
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
            {!remoteCanBook && (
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
                openWeekdays={tenant.settings.open_weekdays}
                isDayMode={isDayMode}
                professionals={selectablePros}
                selectedProId={selectedProId}
                onSelectProfessional={handleProfessionalChange}
                slots={availableSlots}
                dayRemaining={dayRemaining}
                availabilityLoading={slotsLoading || dayLoading}
                availabilityError={availabilityError}
                onRetryAvailability={handleRetryAvailability}
                selectedTime={selectedTime}
                onSelectTime={(time) => { setSelectedTime(time); setAvailabilityError(null); }}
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
                canBook={remoteCanBook}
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

            {/* Reagendar / Cancelar lookup dialog */}
            <div className="text-center pt-1">
              <Dialog open={isLookupOpen} onOpenChange={setIsLookupOpen}>
                <DialogTrigger asChild>
                  <button className="text-xs text-muted-foreground hover:text-foreground underline">
                    Já tem um agendamento? Consultar ou Reagendar
                  </button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Meus Agendamentos</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-2">
                    <div className="space-y-2">
                      <Label htmlFor="lookup-phone" className="text-xs">Digite seu telefone cadastrado</Label>
                      <Input
                        id="lookup-phone"
                        type="tel"
                        name="lookup-phone"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="(00) 00000-0000"
                        value={lookupPhone}
                        onChange={(event) => setLookupPhone(formatPhone(event.target.value))}
                      />
                    </div>

                    {lookupError ? (
                      <p role="alert" className="py-4 text-center text-xs text-destructive">{lookupError}</p>
                    ) : myAppointments.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-4">
                        {cleanLookup.length >= 8
                          ? 'Nenhum agendamento ativo encontrado com este número.'
                          : 'Digite seu telefone completo para buscar seus horários.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {myAppointments.map((appointment) => (
                          <div key={appointment.id} className="p-3 rounded-lg border border-border flex items-center justify-between text-xs">
                            <div>
                              <p className="font-bold text-foreground">
                                {appointment.date} {appointment.time === '00:00' ? '(dia inteiro)' : `às ${appointment.time}`}
                              </p>
                              <p className="text-muted-foreground">{appointment.service_name}</p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive h-8 text-xs"
                              onClick={async () => {
                                if (confirm('Deseja realmente cancelar este horário?')) {
                                  try {
                                    if (isRemoteTenant) {
                                      await changePublicAppointment({
                                        appointmentId: appointment.id,
                                        phone: lookupPhone,
                                        cancel: true,
                                      });
                                      setRemoteAppointments((previous) => previous.filter((item) => item.id !== appointment.id));
                                    } else {
                                      await cancelAppointment(appointment.id);
                                    }
                                    toast.success('Agendamento cancelado');
                                  } catch (error) {
                                    console.error('Unable to cancel public appointment:', error);
                                    toast.error(error instanceof Error ? error.message : 'Não foi possível cancelar o agendamento.');
                                  }
                                }
                              }}
                            >
                              Cancelar
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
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

export default PublicBooking;
