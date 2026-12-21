// Shared by the CRM card and statistics. Month-end anniversaries do not roll into the next month.
import { careInfo } from './order-math.js';

export function supportInfo(deal, now = Date.now()) {
  // клиент отмечен «на обслуживании»: срок ведёт careInfo; снят с обслуживания: долга нет
  if (deal?.care) {
    const c = careInfo(deal, now);
    return c && c.rate ? { until: c.next, overdue: c.days < 0, months: c.months } : null;
  }
  const rate = Number(deal?.support);
  const pays = (deal?.payments || []).filter(p => p.kind === 'support' && Number(p.amount) > 0 && Number.isFinite(Number(p.at)));
  if (!(rate > 0) || !pays.length) return null;
  const first = pays.reduce((at,p)=>Math.min(at,Number(p.at)),Infinity);
  const until = new Date(first);
  const months = pays.reduce((n,p) => n + Math.max(1, Math.round(Number(p.amount) / rate)), 0);
  const day = until.getDate();
  until.setDate(1);
  until.setMonth(until.getMonth() + months);
  const last = new Date(until.getFullYear(), until.getMonth()+1, 0).getDate();
  until.setDate(Math.min(day,last));
  if(!Number.isFinite(until.getTime()))return null;
  return {until:until.getTime(), overdue:until.getTime()<now, months};
}
