// Снимки демо-сайта: телефон в рамке (отправить клиенту) и экран компьютера.
// Те же снимки, поменьше весом, программа заранее кладёт в сборщик (lib/shotsync.js):
// бот присылает их и тогда, когда компьютер выключен.
import { withPage, SETTLE, MOBILE_UA } from './printer.js';
import { phoneCardHtml } from './docs.js';

const CARD = { width: 560, height: 980 };

/** { png } телефон в рамке для мессенджера, { phone, desktop } те же экраны в JPEG для бота. */
export function demoShots(url, name, { timeout = 40000 } = {}) {
  return withPage(async (page) => {
    const size = (width, height, deviceScaleFactor, mobile = false) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
    const snap = async (o) => Buffer.from((await page.send('Page.captureScreenshot', o, 30000)).data, 'base64');
    const open = async () => {
      await page.navigate(url, { timeout });
      await page.evaluate(SETTLE, { timeout: 20000 }).catch(() => {});
    };
    await page.send('Emulation.setScrollbarsHidden', { hidden: true }).catch(() => {});
    await size(1280, 800, 1);
    await open();
    const desktop = await snap({ format: 'jpeg', quality: 82 });
    // телефоном представляемся последним: рамке ниже всё равно, каким браузером её открыли
    await size(390, 844, 2, true);
    await page.send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }).catch(() => {});
    await open();
    const screen = await snap({ format: 'png' });
    await size(CARD.width, CARD.height, 2);
    await page.navigate('about:blank', { timeout });
    const { frameTree } = await page.send('Page.getFrameTree');
    await page.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: phoneCardHtml('data:image/png;base64,' + screen.toString('base64'), name) });
    await page.evaluate('Promise.all([...document.images].map((i) => i.decode()))', { timeout: 15000 });
    const png = await snap({ format: 'png' });
    await size(CARD.width, CARD.height, 1.5);
    const phone = await snap({ format: 'jpeg', quality: 82 });
    return { png, phone, desktop };
  });
}
