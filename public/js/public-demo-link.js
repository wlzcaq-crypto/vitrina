// Public demo links must match the server-recorded proof for that exact saved URL.
export const isVercelProductionUrl = v => typeof v === 'string' &&
  /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(v);
export const isVercelDeploymentId = v => typeof v === 'string' && /^dpl_[a-z0-9]+$/i.test(v);

export function verifiedDemoUrl(demo) {
  const p = demo?.publicLink;
  return p && p.url === demo.publishedUrl && isVercelProductionUrl(p.url) && isVercelDeploymentId(p.deploymentId) &&
    Number.isFinite(p.verifiedAt) && p.verifiedAt > 0 ? p.url : '';
}
