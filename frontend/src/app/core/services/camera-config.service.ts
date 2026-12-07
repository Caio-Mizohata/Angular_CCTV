import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CAMERA_URL_MAX_LENGTH, CAMERAS_API_PATH, LEGACY_CAMERA_STORAGE_KEY, RTSP_URL_PATTERN } from '../constants/camera.constants';
import { CameraConfig, NewCamera } from '../models/camera.model';
import { buildBackendHttpUrl } from './backend-url';

export type CameraListState = 'loading' | 'ready' | 'error';

type CameraChanges = Partial<Pick<CameraConfig, 'label' | 'url' | 'streamEnabled'>>;

export function isValidRtspUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.length <= CAMERA_URL_MAX_LENGTH && RTSP_URL_PATTERN.test(trimmed);
}

/** Câmeras cadastradas via API /api/cameras. Escritas rejeitam a Promise se a API falhar. */
@Injectable({ providedIn: 'root' })
export class CameraConfigService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = buildBackendHttpUrl(inject(DOCUMENT).location, CAMERAS_API_PATH);
  private readonly list = signal<readonly CameraConfig[]>([]);
  private readonly listState = signal<CameraListState>('loading');

  readonly cameras = this.list.asReadonly();
  readonly state = this.listState.asReadonly();

  constructor() {
    void this.reload();
  }

  async reload(): Promise<void> {
    this.listState.set('loading');
    try {
      this.list.set(await firstValueFrom(this.http.get<CameraConfig[]>(this.apiUrl)));
      await this.importLegacyCameras();
      this.listState.set('ready');
    } catch {
      this.listState.set('error');
    }
  }

  async addCamera(camera: NewCamera): Promise<CameraConfig> {
    const created = await firstValueFrom(
      this.http.post<CameraConfig>(this.apiUrl, { ...camera, url: camera.url.trim(), label: camera.label.trim() }),
    );
    this.list.update((cameras) => [...cameras, created]);
    return created;
  }

  async removeCamera(cameraId: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(this.cameraUrl(cameraId)));
    this.list.update((cameras) => cameras.filter((camera) => camera.id !== cameraId));
  }

  /** Nome vazio é ignorado. */
  async setLabel(cameraId: string, label: string): Promise<void> {
    const normalized = label.trim();
    if (normalized) {
      await this.patch(cameraId, { label: normalized });
    }
  }

  async setUrl(cameraId: string, url: string): Promise<void> {
    await this.patch(cameraId, { url: url.trim() });
  }

  async setStreamEnabled(cameraId: string, streamEnabled: boolean): Promise<void> {
    await this.patch(cameraId, { streamEnabled });
  }

  private async patch(cameraId: string, changes: CameraChanges): Promise<void> {
    const updated = await firstValueFrom(this.http.patch<CameraConfig>(this.cameraUrl(cameraId), changes));
    // Só a câmera alterada muda de referência
    this.list.update((cameras) => cameras.map((camera) => (camera.id === cameraId ? updated : camera)));
  }

  private cameraUrl(cameraId: string): string {
    return `${this.apiUrl}/${encodeURIComponent(cameraId)}`;
  }

  /** Importa as câmeras do localStorage se o banco estiver vazio, depois apaga a chave. */
  private async importLegacyCameras(): Promise<void> {
    const storage = legacyStorage();
    const raw = storage?.getItem(LEGACY_CAMERA_STORAGE_KEY);
    if (!storage || raw == null) {
      return;
    }

    if (this.list().length === 0) {
      for (const camera of parseLegacyCameras(raw)) {
        await this.addCamera(camera).catch(() => undefined); // Ignora inválidas
      }
    }
    storage.removeItem(LEGACY_CAMERA_STORAGE_KEY);
  }
}

function legacyStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // Bloqueado pelo navegador
  }
}

function parseLegacyCameras(raw: string): NewCamera[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((item: Partial<NewCamera> | null) =>
      item && typeof item.url === 'string' && isValidRtspUrl(item.url)
        ? [{ url: item.url, label: typeof item.label === 'string' ? item.label : '', streamEnabled: item.streamEnabled !== false }]
        : [],
    );
  } catch {
    return [];
  }
}
