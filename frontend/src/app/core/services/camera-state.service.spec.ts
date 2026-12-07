import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LEGACY_CAMERA_STORAGE_KEY } from '../constants/camera.constants';
import { CameraConfig } from '../models/camera.model';
import { CameraConfigService } from './camera-config.service';
import { CameraStateService } from './camera-state.service';

const API = 'http://localhost:8000/api/cameras';

function camera(id: string, changes: Partial<CameraConfig> = {}): CameraConfig {
  return { id, label: `Câmera ${id}`, url: `rtsp://10.0.0.${id}/1`, streamEnabled: true, urlRevision: 0, ...changes };
}

/** Espera as Promises internas do serviço (firstValueFrom) avançarem até a próxima requisição. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('CameraConfigService', () => {
  let http: HttpTestingController;
  let config: CameraConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    config = TestBed.inject(CameraConfigService);
  });

  afterEach(() => http.verify());

  it('carrega a lista do backend ao iniciar', async () => {
    expect(config.state()).toBe('loading');

    http.expectOne({ method: 'GET', url: API }).flush([camera('1'), camera('2')]);
    await settle();

    expect(config.state()).toBe('ready');
    expect(config.cameras().map((c) => c.id)).toEqual(['1', '2']);
  });

  it('marca erro quando o backend não responde', async () => {
    http.expectOne(API).error(new ProgressEvent('error'));
    await settle();

    expect(config.state()).toBe('error');
    expect(config.cameras()).toEqual([]);
  });

  it('adiciona enviando a URL sem espaços e inclui a resposta na lista', async () => {
    http.expectOne(API).flush([]);
    await settle();

    const added = config.addCamera({ label: ' Portão ', url: '  rtsp://u:p@10.0.0.5/1  ' });
    const request = http.expectOne({ method: 'POST', url: API });
    expect(request.request.body).toEqual({ label: 'Portão', url: 'rtsp://u:p@10.0.0.5/1' });
    request.flush(camera('5', { label: 'Portão', url: 'rtsp://u:****@10.0.0.5/1' }));

    expect((await added).url).toBe('rtsp://u:****@10.0.0.5/1');
    expect(config.cameras().map((c) => c.id)).toEqual(['5']);
  });

  it('atualiza só a câmera alterada e remove', async () => {
    http.expectOne(API).flush([camera('1'), camera('2')]);
    await settle();
    const untouched = config.cameras()[1];

    const patched = config.setUrl('1', ' rtsp://10.0.0.9/2 ');
    const request = http.expectOne({ method: 'PATCH', url: `${API}/1` });
    expect(request.request.body).toEqual({ url: 'rtsp://10.0.0.9/2' });
    request.flush(camera('1', { url: 'rtsp://10.0.0.9/2', urlRevision: 1 }));
    await patched;

    expect(config.cameras()[0].urlRevision).toBe(1);
    expect(config.cameras()[1]).toBe(untouched);

    const removed = config.removeCamera('2');
    http.expectOne({ method: 'DELETE', url: `${API}/2` }).flush(null, { status: 204, statusText: 'No Content' });
    await removed;
    expect(config.cameras().map((c) => c.id)).toEqual(['1']);
  });

  it('rejeita e mantém a lista quando a API recusa', async () => {
    http.expectOne(API).flush([camera('1')]);
    await settle();

    const patched = config.setStreamEnabled('1', false);
    http.expectOne(`${API}/1`).flush({ detail: [] }, { status: 422, statusText: 'Unprocessable Entity' });

    await expect(patched).rejects.toBeTruthy();
    expect(config.cameras()[0].streamEnabled).toBe(true);
  });

  it('ignora nome vazio sem chamar a API', async () => {
    http.expectOne(API).flush([camera('1')]);
    await settle();

    await config.setLabel('1', '   ');
    http.expectNone(`${API}/1`);
  });
});

describe('CameraConfigService importação do localStorage', () => {
  const values = new Map<string, string>();
  const fakeStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
  };

  beforeEach(() => {
    values.clear();
    vi.stubGlobal('localStorage', fakeStorage);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('importa as câmeras antigas quando o banco está vazio e apaga a chave', async () => {
    values.set(
      LEGACY_CAMERA_STORAGE_KEY,
      JSON.stringify([
        { id: 'a', label: 'Portão', url: 'rtsp://10.0.0.1/1', streamEnabled: false },
        { id: 'b', label: 'Ruim', url: 'http://x' },
      ]),
    );
    const http = TestBed.inject(HttpTestingController);
    const config = TestBed.inject(CameraConfigService);

    http.expectOne({ method: 'GET', url: API }).flush([]);
    await settle();
    const post = http.expectOne({ method: 'POST', url: API });
    expect(post.request.body).toEqual({ label: 'Portão', url: 'rtsp://10.0.0.1/1', streamEnabled: false });
    post.flush(camera('1', { label: 'Portão', streamEnabled: false }));
    await settle();

    http.verify();
    expect(config.cameras().map((c) => c.label)).toEqual(['Portão']);
    expect(values.has(LEGACY_CAMERA_STORAGE_KEY)).toBe(false);
  });

  it('não importa se o banco já tem câmeras, mas apaga a chave', async () => {
    values.set(LEGACY_CAMERA_STORAGE_KEY, JSON.stringify([{ label: 'x', url: 'rtsp://10.0.0.1/1' }]));
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(CameraConfigService);

    http.expectOne(API).flush([camera('1')]);
    await settle();

    http.verify();
    expect(values.has(LEGACY_CAMERA_STORAGE_KEY)).toBe(false);
  });
});

describe('CameraStateService', () => {
  let state: CameraStateService;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    state = TestBed.inject(CameraStateService);
    http.expectOne(API).flush([camera('1', { label: 'Original' })]);
    await settle();
  });

  it('combina a lista do backend com o status online', () => {
    expect(state.onlineTotal()).toBe(0);
    state.setCameraOnline('1', true);
    expect(state.cameras()[0]).toEqual(expect.objectContaining({ id: '1', label: 'Original', status: 'online' }));
    expect(state.onlineTotal()).toBe(1);
  });

  it('envia o nome editado sem espaços nas bordas', async () => {
    state.setCameraLabel('1', '  Recepção  ');
    const request = http.expectOne({ method: 'PATCH', url: `${API}/1` });
    expect(request.request.body).toEqual({ label: 'Recepção' });
    request.flush(camera('1', { label: 'Recepção' }));
    await settle();

    expect(state.cameras()[0].label).toBe('Recepção');
  });
});
