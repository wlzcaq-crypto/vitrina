import { isVercelDeploymentId, isVercelProductionUrl } from '../public/js/public-demo-link.js';
export { verifiedDemoUrl } from '../public/js/public-demo-link.js';

export function publicDemoProof(result, now = Date.now()) {
  if (!isVercelProductionUrl(result?.url) || !isVercelDeploymentId(result?.id) || !Number.isFinite(now) || now <= 0)
    throw new Error('Публичная ссылка на демо не подтверждена. Черновик сохранён.');
  return { url: result.url, deploymentId: result.id, verifiedAt: now };
}
