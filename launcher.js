// launcher.js — remplace start.bat
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const children = [];
let shuttingDown = false;

function killAll() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n🛑 Fermeture de tous les services…');
  children.forEach(c => {
    if (!c.killed) {
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', c.pid, '/f', '/t']);
        } else {
          process.kill(-c.pid);
        }
      } catch (e) {}
    }
  });
  setTimeout(() => process.exit(0), 1500);
}

function spawnAndWait(cmd, args, opts) {
  const child = spawn(cmd, args, {
    ...opts,
    stdio: 'inherit',
    shell: true,
    windowsHide: false
  });
  children.push(child);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.log(`⚠️ ${cmd} terminé (code ${code})`);
    }
  });
  return child;
}

async function waitForPort(port, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok || res.status < 500) return true;
    } catch (e) {}
    await new Promise(r => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  console.log('🚀 Démarrage de Sarra-Final…\n');

  // 1. Backend (port 3000)
  console.log('📡 Backend (3000)…');
  const backend = spawnAndWait('node', ['server.js'], { cwd: process.cwd() });

  const backendReady = await waitForPort(3000, 10000);
  if (!backendReady) {
    console.error('❌ Backend non prêt après 10s');
    killAll();
    return;
  }
  console.log('✅ Backend prêt\n');

  // 2. Vite (port 5173)
  console.log('⚡ Vite (5173)…');
  const vite = spawnAndWait('npm', ['run', 'dev'], { cwd: process.cwd() });

  const viteReady = await waitForPort(5173, 15000);
  if (!viteReady) {
    console.error('❌ Vite non prêt après 15s');
    killAll();
    return;
  }
  console.log('✅ Vite prêt\n');

  // 3. Electron
  console.log('🖼️ Electron…\n');
  const electron = spawnAndWait('npx', ['electron', '.'], { cwd: process.cwd() });

  // Quand Electron ferme, on tue tout
  electron.on('exit', () => {
    console.log('\n👋 Electron fermé — nettoyage…');
    killAll();
  });

  // Gestion Ctrl+C
  process.on('SIGINT', killAll);
  process.on('SIGTERM', killAll);
}

main().catch(err => {
  console.error('💥 Erreur launcher :', err.message);
  killAll();
});