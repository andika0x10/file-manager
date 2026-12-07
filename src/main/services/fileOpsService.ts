import { clipboard, shell } from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import yazl from 'yazl';
import yauzl from 'yauzl';
import { normalizeWindowsPath, resolveConflictName } from '../../shared/format';
import type {
  ClipboardState,
  ConflictAction,
  ConflictPrompt,
  ConflictReply,
  FileOpProgress,
  UndoAction,
} from '../../shared/types';
import {
  getWindowsFileClipboard,
  setWindowsFileClipboard,
  showPropertiesWin32,
} from './win32';

interface ActiveOp {
  id: string;
  cancelled: boolean;
}

export class FileOpsService {
  private internalClipboard: ClipboardState | null = null;
  private readonly activeOps = new Map<string, ActiveOp>();
  private readonly pendingConflicts = new Map<
    string,
    (reply: ConflictReply) => void
  >();
  private readonly onProgress: (progress: FileOpProgress) => void;
  private readonly onConflict: (conflict: ConflictPrompt) => void;

  constructor(
    onProgress: (progress: FileOpProgress) => void,
    onConflict: (conflict: ConflictPrompt) => void,
  ) {
    this.onProgress = onProgress;
    this.onConflict = onConflict;
  }

  async openPath(targetPath: string): Promise<{ error?: string }> {
    const err = await shell.openPath(path.resolve(targetPath));
    return err ? { error: err } : {};
  }

  openWith(targetPath: string): void {
    const child = spawn(
      'rundll32.exe',
      ['shell32.dll,OpenAs_RunDLL', path.resolve(targetPath)],
      { detached: true, stdio: 'ignore' },
    );
    child.unref();
  }

  showProperties(targetPath: string): void {
    showPropertiesWin32(path.resolve(targetPath));
  }

  openInTerminal(dirPath: string): void {
    const resolved = path.resolve(dirPath);
    const wt = spawn('wt.exe', ['-d', resolved], {
      detached: true,
      stdio: 'ignore',
    });
    wt.on('error', () => {
      const ps = spawn(
        'powershell.exe',
        [
          '-NoExit',
          '-Command',
          `Set-Location -LiteralPath '${resolved.replace(/'/g, "''")}'`,
        ],
        { detached: true, stdio: 'ignore' },
      );
      ps.unref();
    });
    wt.unref();
  }

  copyPathsAsText(paths: string[]): void {
    clipboard.writeText(paths.map((p) => path.resolve(p)).join('\r\n'));
  }

  setClipboard(state: ClipboardState): void {
    this.internalClipboard = {
      mode: state.mode,
      paths: state.paths.map((p) => normalizeWindowsPath(path.resolve(p))),
    };
    setWindowsFileClipboard(
      this.internalClipboard.paths,
      this.internalClipboard.mode,
    );
  }

  getClipboard(): ClipboardState | null {
    const winClip = getWindowsFileClipboard();
    if (winClip && winClip.paths.length > 0) {
      return {
        mode: winClip.mode,
        paths: winClip.paths.map(normalizeWindowsPath),
      };
    }
    return this.internalClipboard;
  }

  cancelOp(opId: string): void {
    const op = this.activeOps.get(opId);
    if (op) op.cancelled = true;
  }

  replyConflict(reply: ConflictReply): void {
    const resolver = this.pendingConflicts.get(reply.conflictId);
    if (resolver) {
      this.pendingConflicts.delete(reply.conflictId);
      resolver(reply);
    }
  }

  private askConflict(
    opId: string,
    sourcePath: string,
    destPath: string,
    isDirectory: boolean,
  ): Promise<ConflictReply> {
    const conflictId = crypto.randomUUID();
    return new Promise((resolve) => {
      this.pendingConflicts.set(conflictId, resolve);
      this.onConflict({
        opId,
        conflictId,
        sourcePath,
        destPath,
        fileName: path.basename(destPath),
        isDirectory,
      });
    });
  }

  async paste(
    destDir: string,
  ): Promise<{ opId?: string; error?: string; undo?: UndoAction }> {
    const clip = this.getClipboard();
    if (!clip || clip.paths.length === 0) {
      return { error: 'Clipboard is empty' };
    }
    const result = await this.transferFiles(
      clip.paths,
      destDir,
      clip.mode === 'cut' ? 'move' : 'copy',
    );
    if (clip.mode === 'cut' && !result.error) {
      this.internalClipboard = null;
    }
    return result;
  }

  private async getExistingNamesLower(dir: string): Promise<Set<string>> {
    try {
      const names = await fsp.readdir(dir);
      return new Set(names.map((n) => n.toLowerCase()));
    } catch {
      return new Set();
    }
  }

  async transferFiles(
    sourcePaths: string[],
    destDir: string,
    mode: 'copy' | 'move',
  ): Promise<{ opId?: string; error?: string; undo?: UndoAction }> {
    const normDest = normalizeWindowsPath(path.resolve(destDir));
    const opId = crypto.randomUUID();
    const op: ActiveOp = { id: opId, cancelled: false };
    this.activeOps.set(opId, op);

    const movedPairs: Array<{ from: string; to: string }> = [];
    let applyAllAction: ConflictAction | null = null;
    let completed = 0;

    const emit = (currentItem: string, done: boolean, error?: string) => {
      this.onProgress({
        id: opId,
        type: mode,
        currentItem,
        completedItems: completed,
        totalItems: sourcePaths.length,
        bytesDone: completed,
        bytesTotal: sourcePaths.length,
        done,
        error,
        cancelled: op.cancelled,
      });
    };

    try {
      emit(sourcePaths[0] ? path.basename(sourcePaths[0]) : '', false);

      for (const rawSrc of sourcePaths) {
        if (op.cancelled) break;

        const src = normalizeWindowsPath(path.resolve(rawSrc));
        const name = path.basename(src);
        let target = path.join(normDest, name);

        // Prevent copying/moving a folder into itself
        const srcLower = src.toLowerCase();
        const destLower = normDest.toLowerCase();
        if (destLower === srcLower || destLower.startsWith(`${srcLower}\\`)) {
          throw new Error(`Cannot ${mode} "${name}" into itself.`);
        }

        const stat = await fsp.lstat(src);
        const isDir = stat.isDirectory();

        // Check destination conflict
        const samePath = src.toLowerCase() === target.toLowerCase();
        let targetExists = false;
        try {
          await fsp.lstat(target);
          targetExists = true;
        } catch {
          targetExists = false;
        }

        if (samePath) {
          if (mode === 'move') {
            completed++;
            emit(name, false);
            continue;
          }
          // Copy in same folder -> auto "name (2).ext"
          const existing = await this.getExistingNamesLower(normDest);
          const uniqueName = resolveConflictName(existing, name, isDir);
          target = path.join(normDest, uniqueName);
        } else if (targetExists) {
          let action: ConflictAction;
          if (applyAllAction) {
            action = applyAllAction;
          } else {
            const reply = await this.askConflict(opId, src, target, isDir);
            action = reply.action;
            if (reply.applyToAll) {
              applyAllAction = action;
            }
          }

          if (action === 'cancel') {
            op.cancelled = true;
            break;
          }
          if (action === 'skip') {
            completed++;
            emit(name, false);
            continue;
          }
          if (action === 'keepBoth') {
            const existing = await this.getExistingNamesLower(normDest);
            const uniqueName = resolveConflictName(existing, name, isDir);
            target = path.join(normDest, uniqueName);
          } else if (action === 'replace') {
            await fsp.rm(target, { recursive: true, force: true });
          }
        }

        emit(name, false);

        if (mode === 'move') {
          try {
            await fsp.rename(src, target);
          } catch (err) {
            const code = (err as NodeJS.ErrnoException).code;
            if (code === 'EXDEV') {
              // Cross-drive move: copy then remove
              await fsp.cp(src, target, { recursive: true, force: true });
              await fsp.rm(src, { recursive: true, force: true });
            } else {
              throw err;
            }
          }
          movedPairs.push({ from: src, to: target });
        } else {
          await fsp.cp(src, target, { recursive: true, force: true });
        }

        completed++;
        emit(name, false);
      }

      emit('', true);
      const undo: UndoAction | undefined =
        mode === 'move' && movedPairs.length > 0
          ? {
              type: 'move',
              description: `Move ${movedPairs.length} item(s)`,
              items: movedPairs,
            }
          : undefined;
      return { opId, undo };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit('', true, msg);
      return { opId, error: msg };
    } finally {
      this.activeOps.delete(opId);
    }
  }

  async renameItem(
    oldPath: string,
    newName: string,
  ): Promise<{ newPath?: string; error?: string }> {
    const trimmed = newName.trim();
    if (!trimmed || /[<>:"/\\|?*]/.test(trimmed)) {
      return { error: 'Invalid file name' };
    }
    const resolvedOld = path.resolve(oldPath);
    const newPath = path.join(path.dirname(resolvedOld), trimmed);
    if (resolvedOld === newPath) {
      return { newPath: normalizeWindowsPath(newPath) };
    }
    try {
      await fsp.rename(resolvedOld, newPath);
      return { newPath: normalizeWindowsPath(newPath) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  async trashItems(paths: string[]): Promise<{ error?: string }> {
    try {
      for (const p of paths) {
        await shell.trashItem(path.resolve(p));
      }
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  async deletePermanent(
    paths: string[],
  ): Promise<{ opId?: string; error?: string }> {
    const opId = crypto.randomUUID();
    const op: ActiveOp = { id: opId, cancelled: false };
    this.activeOps.set(opId, op);
    let completed = 0;

    const emit = (currentItem: string, done: boolean, error?: string) => {
      this.onProgress({
        id: opId,
        type: 'delete',
        currentItem,
        completedItems: completed,
        totalItems: paths.length,
        bytesDone: completed,
        bytesTotal: paths.length,
        done,
        error,
        cancelled: op.cancelled,
      });
    };

    try {
      for (const p of paths) {
        if (op.cancelled) break;
        const resolved = path.resolve(p);
        emit(path.basename(resolved), false);
        await fsp.rm(resolved, { recursive: true, force: true });
        completed++;
      }
      emit('', true);
      return { opId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit('', true, msg);
      return { opId, error: msg };
    } finally {
      this.activeOps.delete(opId);
    }
  }

  async createFolder(
    parentDir: string,
    requestedName = 'New folder',
  ): Promise<{ path?: string; name?: string; error?: string }> {
    try {
      const dir = path.resolve(parentDir);
      const existing = await this.getExistingNamesLower(dir);
      const name = resolveConflictName(existing, requestedName, true);
      const target = path.join(dir, name);
      await fsp.mkdir(target);
      return { path: normalizeWindowsPath(target), name };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  async createFile(
    parentDir: string,
    requestedName = 'New Text Document.txt',
  ): Promise<{ path?: string; name?: string; error?: string }> {
    try {
      const dir = path.resolve(parentDir);
      const existing = await this.getExistingNamesLower(dir);
      const name = resolveConflictName(existing, requestedName, false);
      const target = path.join(dir, name);
      await fsp.writeFile(target, '', { flag: 'wx' });
      return { path: normalizeWindowsPath(target), name };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  async zipItems(
    sourcePaths: string[],
    destZipPath?: string,
  ): Promise<{ opId?: string; error?: string }> {
    if (sourcePaths.length === 0) return { error: 'No items selected' };
    const opId = crypto.randomUUID();
    const op: ActiveOp = { id: opId, cancelled: false };
    this.activeOps.set(opId, op);

    const firstResolved = path.resolve(sourcePaths[0]);
    const parentDir = path.dirname(firstResolved);
    let targetZip = destZipPath;
    if (!targetZip) {
      const existing = await this.getExistingNamesLower(parentDir);
      const baseName =
        sourcePaths.length === 1
          ? `${path.parse(firstResolved).name}.zip`
          : 'Archive.zip';
      targetZip = path.join(
        parentDir,
        resolveConflictName(existing, baseName, false),
      );
    }

    // Collect all files to zip
    const filesToAdd: Array<{ fullPath: string; zipPath: string }> = [];
    const emptyDirs: string[] = [];

    const collect = async (curPath: string, relBase: string) => {
      const st = await fsp.lstat(curPath);
      if (st.isDirectory()) {
        const children = await fsp.readdir(curPath);
        if (children.length === 0) {
          emptyDirs.push(relBase);
        } else {
          for (const child of children) {
            await collect(path.join(curPath, child), `${relBase}/${child}`);
          }
        }
      } else if (st.isFile()) {
        filesToAdd.push({ fullPath: curPath, zipPath: relBase });
      }
    };

    try {
      for (const p of sourcePaths) {
        const resolved = path.resolve(p);
        await collect(resolved, path.basename(resolved));
      }

      const total = filesToAdd.length + emptyDirs.length;
      let completed = 0;

      const emit = (currentItem: string, done: boolean, error?: string) => {
        this.onProgress({
          id: opId,
          type: 'zip',
          currentItem,
          completedItems: completed,
          totalItems: Math.max(1, total),
          bytesDone: completed,
          bytesTotal: Math.max(1, total),
          done,
          error,
          cancelled: op.cancelled,
        });
      };

      const zipfile = new yazl.ZipFile();
      const outStream = fs.createWriteStream(targetZip);
      zipfile.outputStream.pipe(outStream);

      const finishPromise = new Promise<void>((resolve, reject) => {
        outStream.on('close', resolve);
        outStream.on('error', reject);
        zipfile.outputStream.on('error', reject);
      });

      for (const dirRel of emptyDirs) {
        if (op.cancelled) break;
        zipfile.addEmptyDirectory(dirRel);
        completed++;
        emit(dirRel, false);
      }

      for (const item of filesToAdd) {
        if (op.cancelled) break;
        zipfile.addFile(item.fullPath, item.zipPath);
        completed++;
        emit(item.zipPath, false);
      }

      zipfile.end();
      await finishPromise;

      if (op.cancelled) {
        await fsp.rm(targetZip, { force: true }).catch(() => {});
      }

      emit('', true);
      return { opId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.onProgress({
        id: opId,
        type: 'zip',
        currentItem: '',
        completedItems: 0,
        totalItems: 1,
        bytesDone: 0,
        bytesTotal: 1,
        done: true,
        error: msg,
      });
      return { opId, error: msg };
    } finally {
      this.activeOps.delete(opId);
    }
  }

  async unzipItem(
    zipPath: string,
    destDir: string,
  ): Promise<{ opId?: string; error?: string }> {
    const opId = crypto.randomUUID();
    const op: ActiveOp = { id: opId, cancelled: false };
    this.activeOps.set(opId, op);

    const resolvedZip = path.resolve(zipPath);
    const resolvedDest = path.resolve(destDir);

    try {
      await fsp.mkdir(resolvedDest, { recursive: true });

      await new Promise<void>((resolve, reject) => {
        yauzl.open(resolvedZip, { lazyEntries: true }, (openErr, zipfile) => {
          if (openErr || !zipfile) {
            reject(openErr ?? new Error('Unable to open zip archive'));
            return;
          }

          const total = zipfile.entryCount || 1;
          let completed = 0;

          const emit = (currentItem: string, done: boolean) => {
            this.onProgress({
              id: opId,
              type: 'unzip',
              currentItem,
              completedItems: completed,
              totalItems: total,
              bytesDone: completed,
              bytesTotal: total,
              done,
              cancelled: op.cancelled,
            });
          };

          zipfile.on('error', reject);
          zipfile.on('end', () => {
            emit('', true);
            resolve();
          });

          zipfile.on('entry', async (entry: yauzl.Entry) => {
            if (op.cancelled) {
              zipfile.close();
              emit('', true);
              resolve();
              return;
            }

            try {
              // Zip-slip protection
              const targetPath = path.resolve(resolvedDest, entry.fileName);
              const destPrefix = resolvedDest.endsWith(path.sep)
                ? resolvedDest
                : `${resolvedDest}${path.sep}`;
              if (
                targetPath.toLowerCase() !== resolvedDest.toLowerCase() &&
                !targetPath.toLowerCase().startsWith(destPrefix.toLowerCase())
              ) {
                throw new Error(`Unsafe zip entry path: ${entry.fileName}`);
              }

              emit(entry.fileName, false);

              if (entry.fileName.endsWith('/')) {
                await fsp.mkdir(targetPath, { recursive: true });
                completed++;
                zipfile.readEntry();
              } else {
                await fsp.mkdir(path.dirname(targetPath), { recursive: true });
                zipfile.openReadStream(entry, (streamErr, readStream) => {
                  if (streamErr || !readStream) {
                    reject(streamErr ?? new Error('Failed to read zip entry'));
                    return;
                  }
                  const writeStream = fs.createWriteStream(targetPath);
                  readStream.on('error', reject);
                  writeStream.on('error', reject);
                  writeStream.on('close', () => {
                    completed++;
                    zipfile.readEntry();
                  });
                  readStream.pipe(writeStream);
                });
              }
            } catch (e) {
              zipfile.close();
              reject(e);
            }
          });

          zipfile.readEntry();
        });
      });

      return { opId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.onProgress({
        id: opId,
        type: 'unzip',
        currentItem: '',
        completedItems: 0,
        totalItems: 1,
        bytesDone: 0,
        bytesTotal: 1,
        done: true,
        error: msg,
      });
      return { opId, error: msg };
    } finally {
      this.activeOps.delete(opId);
    }
  }

  async undoAction(action: UndoAction): Promise<{ error?: string }> {
    try {
      for (let i = action.items.length - 1; i >= 0; i--) {
        const { from, to } = action.items[i];
        await fsp.rename(to, from);
      }
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }
}
