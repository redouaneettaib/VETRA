import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://127.0.0.1:3000';
const CHROME_BIN =
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const DEBUG_PORT = 9229;
const OUT_DIR = path.join(process.cwd(), 'public', 'tutoriel', 'images');
const PASSWORD = process.env.PREVIEW_PASSWORD || 'VetraPreview2026!';

fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
  private ws!: WebSocket;
  private id = 0;
  private pending = new Map<
    number,
    { resolve: (v: any) => void; reject: (e: Error) => void }
  >();

  async connect(wsUrl: string) {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) =>
        reject(new Error(`CDP WS error: ${String(err)}`)),
      );
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        }
      });
    });
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs<T = any>(expression: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `JS Eval error: ${JSON.stringify(res.exceptionDetails)}`,
      );
    }
    return res.result?.value as T;
  }

  async waitFor(
    predicateJs: string,
    timeoutMs = 15000,
    label = 'condition',
  ): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.evalJs<boolean>(`Boolean(${predicateJs})`);
      if (ok) return;
      await sleep(220);
    }
    throw new Error(`Timeout waiting for ${label}`);
  }

  async clickButtonContaining(text: string, exact = false): Promise<boolean> {
    return this.evalJs<boolean>(`(() => {
      const wanted = ${JSON.stringify(text)}.toLowerCase();
      const els = Array.from(document.querySelectorAll('button, a, [role="tab"]'));
      const found = els.find((el) => {
        const t = (el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        return ${exact ? 't === wanted' : 't.includes(wanted)'};
      });
      if (!found) return false;
      found.scrollIntoView({ block: 'center', behavior: 'instant' });
      found.click();
      return true;
    })()`);
  }

  async scrollToElementContaining(
    selector: string,
    text: string,
    offsetY = -20,
  ): Promise<boolean> {
    return this.evalJs<boolean>(`(() => {
      const wanted = ${JSON.stringify(text)}.toLowerCase();
      const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const found = els.find((el) =>
        (el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase().includes(wanted)
      );
      if (!found) return false;
      const top = found.getBoundingClientRect().top + window.scrollY + (${offsetY});
      window.scrollTo(0, Math.max(0, top));
      return true;
    })()`);
  }

  async screenshot(filename: string) {
    // Hide Next.js dev indicator badge if present so screenshots stay clean & institutional
    await this.evalJs(`(() => {
      document.querySelectorAll('nextjs-portal, [data-nextjs-toast], #__next-build-watcher').forEach((el) => {
        el.style.display = 'none';
      });
    })()`);
    await sleep(300);
    const res = await this.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
    });
    const buf = Buffer.from(res.data, 'base64');
    fs.writeFileSync(path.join(OUT_DIR, filename), buf);
    console.log(`Captured ${filename} (${(buf.length / 1024).toFixed(1)} KB)`);
  }

  async login(email: string) {
    await this.evalJs(`(async () => {
      await fetch('/api/logout', { method: 'POST' });
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ${JSON.stringify(email)}, password: ${JSON.stringify(PASSWORD)} })
      });
      if (!r.ok) throw new Error('Login failed for ' + ${JSON.stringify(email)} + ': ' + r.status);
    })()`);
    await this.send('Page.navigate', { url: BASE_URL });
    await this.waitFor(
      `document.body && document.body.innerText.includes('Déconnexion')`,
      15000,
      `logged in as ${email}`,
    );
    await sleep(900);
    await this.evalJs('window.scrollTo(0, 0)');
    await sleep(400);
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function startChrome(): Promise<ChildProcess> {
  const proc = spawn(
    CHROME_BIN,
    [
      `--remote-debugging-port=${DEBUG_PORT}`,
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      if (r.ok) return proc;
    } catch {
      // wait
    }
    await sleep(250);
  }
  proc.kill('SIGKILL');
  throw new Error('Failed to start chrome-headless-shell');
}

async function main() {
  // Remove old VETRA numbered screenshots before writing fresh e-Reporting captures
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (/^\d{2}_.*\.png$/.test(f)) {
      fs.unlinkSync(path.join(OUT_DIR, f));
    }
  }

  const chrome = await startChrome();
  const cdp = new CdpClient();

  try {
    const listRes = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
    const targets = (await listRes.json()) as any[];
    const pageTarget = targets.find((t) => t.type === 'page') ?? targets[0];
    await cdp.connect(pageTarget.webSocketDebuggerUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1.5,
      mobile: false,
    });

    // -----------------------------------------------------------------------
    // 1. CONNEXION & MOT DE PASSE OUBLIÉ (CURRENT e-Reporting LOGIN)
    // -----------------------------------------------------------------------
    await cdp.send('Page.navigate', { url: BASE_URL });
    await cdp.waitFor(
      `document.body && document.body.innerText.includes('Connexion à e-Reporting')`,
      15000,
      'login screen',
    );
    await sleep(900);
    await cdp.screenshot('01_connexion.png');

    await cdp.clickButtonContaining('Mot de passe oublié');
    await sleep(600);
    await cdp.screenshot('02_mot_de_passe_oublie.png');

    // -----------------------------------------------------------------------
    // 2. ADMINISTRATEUR NATIONAL (5 ADMIN TABS)
    // -----------------------------------------------------------------------
    await cdp.login('admin@vetra.local');
    await cdp.waitFor(
      `document.body.innerText.includes('Organisation nationale')`,
      12000,
      'admin org',
    );
    await sleep(600);
    await cdp.screenshot('03_admin_organisation.png');

    await cdp.clickButtonContaining('Services', true);
    await sleep(700);
    await cdp.screenshot('04_admin_services.png');

    await cdp.clickButtonContaining('Comptes utilisateurs');
    await sleep(700);
    await cdp.screenshot('05_admin_comptes.png');

    await cdp.clickButtonContaining('Habilitations', true);
    await sleep(700);
    await cdp.screenshot('06_admin_habilitations.png');

    await cdp.clickButtonContaining('Messagerie', true);
    await sleep(700);
    await cdp.screenshot('07_admin_messagerie.png');

    // -----------------------------------------------------------------------
    // 3. DIRECTION CENTRALE — DASHBOARD, MAP, RAPPORTS, POWER BI REPORTING
    // -----------------------------------------------------------------------
    await cdp.login('direction@vetra.local');
    await cdp.waitFor(
      `document.body.innerText.includes('Services attendus')`,
      12000,
      'central dashboard',
    );
    // Select Août 2026 (rich 100% validated dataset) for crisp national charts
    await cdp.clickButtonContaining('Aoû', true);
    await sleep(900);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(300);
    await cdp.screenshot('08_central_dashboard.png');

    await cdp.scrollToElementContaining('h2, h3, div', 'Progression de la saisie par région', -18);
    await sleep(600);
    await cdp.screenshot('09_central_carte.png');

    await cdp.evalJs('window.scrollTo(0, 0)');
    await cdp.clickButtonContaining('Rapports et validation');
    await cdp.waitFor(
      `document.body.innerText.includes('Total consolidé') || document.body.innerText.includes('Complétude')`,
      12000,
      'central rapports',
    );
    await sleep(800);
    await cdp.screenshot('10_central_rapports.png');

    // REPORTING OFFICIEL (NEW POWER BI MODULE!)
    await cdp.clickButtonContaining('Reporting officiel');
    await cdp.waitFor(
      `document.body.innerText.includes('Tableau de bord BI') && document.body.innerText.includes('Indicateurs DPA')`,
      15000,
      'reporting bi loaded',
    );
    // Switch Rapport to Annuel so 2025/2026 full KPI & trends shine
    await cdp.evalJs(`(() => {
      const selects = Array.from(document.querySelectorAll('select'));
      const modeSel = selects.find((s) => Array.from(s.options).some((o) => o.value === 'annual'));
      if (modeSel) {
        modeSel.value = 'annual';
        modeSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await sleep(1200);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(400);
    await cdp.screenshot('11_reporting_bi_kpi.png');

    // Scroll to the NEW Studio d'analyse multi-paramètres (Power BI) and select a rich preset!
    await cdp.scrollToElementContaining(
      'h3, h4, section, div',
      'Studio d’analyse multi-paramètres',
      -12,
    );
    await sleep(900);
    // Click "Entre années" to showcase multi-year comparison right in the screenshot
    await cdp.clickButtonContaining('Entre années');
    await sleep(1000);
    await cdp.scrollToElementContaining(
      'h3, h4, section, div',
      'Studio d’analyse multi-paramètres',
      -12,
    );
    await sleep(500);
    await cdp.screenshot('12_reporting_studio_bi.png');

    // Also capture "Séparément (Fiches)" view of the Studio!
    await cdp.clickButtonContaining('Séparément');
    await sleep(900);
    await cdp.scrollToElementContaining(
      'h3, h4, section, div',
      'Studio d’analyse multi-paramètres',
      -12,
    );
    await sleep(400);
    await cdp.screenshot('13_reporting_studio_fiches.png');

    // Switch to Indicateurs DPA tab
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(300);
    await cdp.clickButtonContaining('Indicateurs DPA');
    await sleep(800);
    await cdp.screenshot('14_reporting_dpa.png');

    // Switch to Suivi des transmissions tab
    await cdp.clickButtonContaining('Suivi des transmissions');
    await sleep(800);
    await cdp.screenshot('15_reporting_suivi.png');

    // Switch to Détail par rubrique tab
    await cdp.clickButtonContaining('Détail par rubrique');
    await sleep(800);
    await cdp.screenshot('16_reporting_rubriques.png');

    // -----------------------------------------------------------------------
    // 4. DIRECTION RÉGIONALE & CHEF DE DIVISION
    // -----------------------------------------------------------------------
    await cdp.login('dr.casa@vetra.local');
    await cdp.waitFor(
      `document.body.innerText.includes('Services attendus')`,
      12000,
      'dr dashboard',
    );
    await cdp.clickButtonContaining('Aoû', true);
    await sleep(800);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(300);
    await cdp.screenshot('17_dr_dashboard.png');

    await cdp.login('division.casa@vetra.local');
    await cdp.clickButtonContaining('Rapports et validation');
    await sleep(900);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(300);
    await cdp.screenshot('18_division_validation.png');

    // -----------------------------------------------------------------------
    // 5. CHEF DE SERVICE (NEW CASCADING SAISIE!) & DIRECTEUR DCSP
    // -----------------------------------------------------------------------
    await cdp.login('chef.casa@vetra.local');
    await cdp.clickButtonContaining('Saisie mensuelle');
    await cdp.waitFor(
      `document.body.innerText.includes('Marché local') || document.body.innerText.includes('Rubrique active')`,
      12000,
      'chef saisie cascade',
    );
    await cdp.clickButtonContaining('Aoû', true);
    await sleep(900);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(350);
    await cdp.screenshot('19_chef_saisie_cascade.png');

    // Open Sommaire drawer to illustrate full progress overview
    await cdp.clickButtonContaining('Sommaire');
    await sleep(600);
    await cdp.screenshot('20_chef_saisie_sommaire.png');

    // Directeur DCSP (Section IV Importation)
    await cdp.login('dcsp.casa@vetra.local');
    await cdp.clickButtonContaining('Saisie mensuelle');
    await sleep(900);
    await cdp.clickButtonContaining('Aoû', true);
    await sleep(800);
    await cdp.evalJs('window.scrollTo(0, 0)');
    await sleep(350);
    await cdp.screenshot('21_dcsp_saisie.png');

    console.log('ALL 21 LIVE e-Reporting SCREENSHOTS CAPTURED SUCCESSFULLY!');
  } finally {
    cdp.close();
    chrome.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
