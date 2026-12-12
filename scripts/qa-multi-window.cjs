const { _electron, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Pptx = require('pptxgenjs');
const JSZip = require('jszip');

async function check() {
  const root = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'slide-windows-'));
  const executablePath = process.env.SLIDE_TEST_EXE || require('electron');
  const args = [...(process.env.SLIDE_TEST_EXE ? [] : [path.resolve('.')]), '--user-data-dir=' + path.join(root, 'profile')];
  const a = path.join(root, 'Alpha.pptx'), b = path.join(root, 'Bravo.pptx');
  for (const file of [a,b]) {
    const pptx = new Pptx();
    pptx.title = path.basename(file);
    pptx.addSlide().addText(pptx.title, { x: 1, y: 1, w: 4, h: 1 });
    await pptx.writeFile({ fileName: file });
  }
  const count = async file => (await JSZip.loadAsync(await fs.readFile(file))).file(/^ppt\/slides\/slide\d+\.xml$/).length;
  const slides = p => p.locator('.thumbnail-row');
  const focus = async p => {
    await (await app.browserWindow(p)).evaluate(w => w.focus());
    await expect.poll(() => p.evaluate(() => document.hasFocus())).toBe(true);
  };
  const launch = (...files) => _electron.launch({ executablePath, args: [...args,...files], timeout: 15000 });
  let app = await launch(a);
  try {
    const first = await app.firstWindow();
    await expect(first).toHaveTitle(/Alpha/, { timeout: 10000 });
    await first.keyboard.press('Control+m');
    await expect(slides(first)).toHaveCount(2);
    const next = app.waitForEvent('window', {timeout:10000});
    spawn(executablePath, [...args,b], {stdio:'ignore'});
    const second = await next;
    await expect(second).toHaveTitle(/Bravo/);
    await expect(slides(first)).toHaveCount(2);
    await expect(slides(second)).toHaveCount(1);
    console.log('Independent editors opened');
    await focus(second);
    await second.keyboard.press('Control+c');
    await focus(first);
    await first.keyboard.press('Control+v');
    await expect(slides(first)).toHaveCount(3);
    await expect(slides(first).last()).toContainText('Bravo');
    await first.keyboard.press('Control+z');
    await expect(slides(first)).toHaveCount(2);
    await expect(slides(second)).toHaveCount(1);
    await first.keyboard.press('Control+y');
    await expect(slides(first)).toHaveCount(3);
    await first.keyboard.press('Control+s');
    await expect.poll(() => count(a)).toBe(3);
    expect(await count(b)).toBe(1);
    console.log('Copy, undo, redo and save passed');
    await focus(second);
    await second.keyboard.press('Control+m');
    await expect(slides(second)).toHaveCount(2);
    await second.keyboard.press('Control+s');
    await expect.poll(() => count(b)).toBe(2);
    expect(await count(a)).toBe(3);
    await app.evaluate(({dialog}, filename) => {
      dialog.showSaveDialog = async () => ({ canceled:false, filePath:filename });
    }, a);
    await second.keyboard.press('Control+Shift+s');
    await expect(second.getByText(/다른 창에서 편집 중인 파일/).first()).toBeVisible();
    expect(await count(a)).toBe(3);
    spawn(executablePath, [...args,a], {stdio:'ignore'});
    await expect.poll(() => first.evaluate(() => document.hasFocus())).toBe(true);
    expect(app.windows().length).toBe(2);
    console.log('Save conflict and duplicate open passed');
    await first.keyboard.press('Control+m');
    await expect(slides(first)).toHaveCount(4);
    await focus(second);
    await second.keyboard.press('Control+m');
    await expect(slides(second)).toHaveCount(3);
    await first.waitForTimeout(1500);
    expect(await fs.readdir(path.join(root,'profile','unsaved-windows'))).toHaveLength(2);
    // Simulate a crash of this isolated fixture process only.
    const pid = await app.evaluate(() => process.pid);
    process.kill(pid, 'SIGKILL');
    await new Promise(resolve => setTimeout(resolve,1200));
    expect(await fs.readdir(path.join(root,'profile','unsaved-windows'))).toHaveLength(2);
    app = await launch();
    await expect.poll(() => app.windows().length).toBe(2);
    await expect.poll(async () => (await Promise.all(app.windows().map(p => slides(p).count()))).sort()).toEqual([3,4]);
    console.log('Both dirty buffers recovered');
    const [left,right] = app.windows();
    await app.evaluate(({dialog}) => {dialog.showMessageBoxSync = () => 0;});
    await (await app.browserWindow(left)).evaluate(w => w.close());
    await right.waitForTimeout(450);
    expect(app.windows().length).toBe(2);
    await app.evaluate(({dialog}) => {dialog.showMessageBoxSync = () => 1;});
    await focus(left);
    await left.keyboard.press('Control+w').catch(error => {
      if (!left.isClosed()) throw error;
    });
    await expect.poll(() => app.windows().length).toBe(1);
    await focus(right);
    await right.keyboard.press('Control+n');
    await right.locator('.new-layouts button').last().click({ timeout: 3000 });
    await right.locator('.dialog-actions .primary').click();
    await expect.poll(() => app.windows().length).toBe(2);
    await expect(slides(app.windows()[1])).toHaveCount(1);
    console.log('Close cancellation, discard and New passed');
    const fresh = app.windows()[1];
    await focus(fresh);
    await app.evaluate(({dialog}, files) => {
      dialog.showOpenDialog = async (_win, options) => {
        if (!options.properties.includes('multiSelections')) throw Error('Missing multi-select');
        return { canceled: false, filePaths: files };
      };
    }, [a,b]);
    await fresh.keyboard.press('Control+o');
    await expect.poll(() => app.windows().length).toBe(4);
    await expect.poll(async () => (await Promise.all(app.windows().slice(2).map(p => slides(p).count()))).sort()).toEqual([2,3]);
    const recent = await fresh.evaluate(() => window.desktop.recentFiles());
    await fresh.evaluate(id => window.desktop.openRecentFile(id), recent[0].id);
    expect(app.windows()).toHaveLength(4);
    expect(await fs.readdir(path.join(root,'profile','unsaved-windows'))).toHaveLength(1);
    console.log('Multiple selection and recent files passed');
  } finally {
    await app.evaluate(({app}) => { setTimeout(() => app.exit(0),100); }).catch(()=>{});
  }
}
check().catch(error => { console.error(error.stack); process.exitCode = 1; });
