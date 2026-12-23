import type { Professional, Service } from '../../db/schema.js';
import { conflict, notFound } from '../../shared/errors.js';
import { catalogRepository as repo } from './catalog.repository.js';

export const serviceDto = (s: Service) => ({
  id: s.id,
  name: s.name,
  description: s.description,
  durationMinutes: s.durationMinutes,
  price: Number(s.price),
  capacity: s.capacity,
  active: s.active,
  sortOrder: s.sortOrder,
});
export const professionalDto = (p: Professional) => ({
  id: p.id,
  name: p.name,
  roleTitle: p.roleTitle,
  phone: p.phone,
  active: p.active,
});

const priceStr = (n?: number) => (n === undefined ? {} : { price: n.toFixed(2) });

export const catalogService = {
  async listServices(tenantId: string) {
    return (await repo.listServices(tenantId)).map(serviceDto);
  },
  async createService(tenantId: string, b: { price: number } & Record<string, unknown>) {
    const { price, ...rest } = b;
    return serviceDto(await repo.insertService({ tenantId, ...(rest as object), price: price.toFixed(2) } as never));
  },
  async updateService(tenantId: string, id: string, b: { price?: number } & Record<string, unknown>) {
    const { price, ...rest } = b;
    const s = await repo.updateService(tenantId, id, { ...rest, ...priceStr(price) });
    if (!s) throw notFound('Servico nao encontrado', 'SERVICE_NOT_FOUND');
    return serviceDto(s);
  },
  /** Com historico: arquiva (some das listas, preserva agendamentos). Sem: apaga. */
  async removeService(tenantId: string, id: string) {
    if (!(await repo.getService(tenantId, id))) throw notFound('Servico nao encontrado', 'SERVICE_NOT_FOUND');
    if (await repo.serviceHasHistory(tenantId, id)) {
      await repo.updateService(tenantId, id, { active: false, archivedAt: new Date() });
    } else {
      await repo.deleteService(tenantId, id);
    }
  },

  async listProfessionals(tenantId: string) {
    return (await repo.listProfessionals(tenantId)).map(professionalDto);
  },
  async createProfessional(tenantId: string, b: Record<string, unknown>) {
    return professionalDto(await repo.insertProfessional({ tenantId, ...b } as never));
  },
  async updateProfessional(tenantId: string, id: string, b: { active?: boolean } & Record<string, unknown>) {
    if (b.active === false) await this.assertNotLastActive(tenantId, id);
    const p = await repo.updateProfessional(tenantId, id, b);
    if (!p) throw notFound('Profissional nao encontrado', 'PROFESSIONAL_NOT_FOUND');
    return professionalDto(p);
  },
  async removeProfessional(tenantId: string, id: string) {
    const p = await repo.getProfessional(tenantId, id);
    if (!p) throw notFound('Profissional nao encontrado', 'PROFESSIONAL_NOT_FOUND');
    if (p.active) await this.assertNotLastActive(tenantId, id);
    if (await repo.professionalHasHistory(tenantId, id)) {
      await repo.updateProfessional(tenantId, id, { active: false, archivedAt: new Date() });
    } else {
      await repo.deleteProfessional(tenantId, id);
    }
  },
  /** Agendamento exige >= 1 profissional ativo. */
  async assertNotLastActive(tenantId: string, id: string) {
    const p = await repo.getProfessional(tenantId, id);
    if (p?.active && (await repo.countActiveProfessionals(tenantId)) <= 1) {
      throw conflict('LAST_PROFESSIONAL', 'O negocio precisa de ao menos um profissional ativo');
    }
  },
};
