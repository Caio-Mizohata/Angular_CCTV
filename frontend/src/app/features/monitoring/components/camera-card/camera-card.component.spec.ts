import { TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';

import { CameraViewModel } from '../../../../core/models/camera.model';
import { CameraStreamService } from '../../../../core/services/camera-stream.service';
import { CameraCardComponent } from './camera-card.component';

const CAMERA: CameraViewModel = {
  id: '1',
  label: 'Camera 01',
  url: 'rtsp://10.0.0.1:554/1',
  streamEnabled: true,
  urlRevision: 0,
  status: 'offline',
};

describe('CameraCardComponent reconnect', () => {
  let connectCalls: number;
  let connectedIds: string[];

  beforeEach(() => {
    connectCalls = 0;
    connectedIds = [];
    TestBed.configureTestingModule({
      imports: [CameraCardComponent],
      providers: [
        {
          provide: CameraStreamService,
          useValue: {
            connect: (cameraId: string) => {
              connectCalls++;
              connectedIds.push(cameraId);
              return NEVER;
            },
          },
        },
      ],
    });
  });

  async function createCard(camera: CameraViewModel) {
    const fixture = TestBed.createComponent(CameraCardComponent);
    fixture.componentRef.setInput('camera', camera);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('reinicia a conexão da própria câmera ao clicar em Reconectar', async () => {
    const fixture = await createCard(CAMERA);
    expect(connectCalls).toBe(1);

    const button = fixture.nativeElement.querySelector('.reconnect-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(connectCalls).toBe(2);
  });

  it('não dispara seleção do card ao clicar em Reconectar', async () => {
    const fixture = await createCard(CAMERA);
    const selected: string[] = [];
    fixture.componentInstance.selected.subscribe((id: string) => selected.push(id));

    const button = fixture.nativeElement.querySelector('.reconnect-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    expect(selected).toEqual([]);
  });

  it('conecta pelo id e reconecta só quando a URL da câmera muda (urlRevision)', async () => {
    const fixture = await createCard(CAMERA);

    fixture.componentRef.setInput('camera', { ...CAMERA, label: 'Outro nome', status: 'online' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(connectedIds).toEqual(['1']);

    fixture.componentRef.setInput('camera', { ...CAMERA, urlRevision: 1 });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(connectedIds).toEqual(['1', '1']);
  });

  it('desabilita Reconectar em câmera com stream desativado', async () => {
    const fixture = await createCard({ ...CAMERA, streamEnabled: false });
    const button = fixture.nativeElement.querySelector('.reconnect-button') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    expect(connectCalls).toBe(0);
  });
});

describe('CameraCardComponent label', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CameraCardComponent],
      providers: [{ provide: CameraStreamService, useValue: { connect: () => NEVER } }],
    });
  });

  it('emite o nome digitado sem espaços nas bordas', () => {
    const fixture = TestBed.createComponent(CameraCardComponent);
    fixture.componentRef.setInput('camera', CAMERA);
    fixture.detectChanges();

    const emitted: string[] = [];
    fixture.componentInstance.labelChange.subscribe((label: string) => emitted.push(label));

    const input = fixture.nativeElement.querySelector('.camera-name') as HTMLInputElement;
    input.value = '  Portão  ';
    input.dispatchEvent(new Event('change'));

    expect(emitted).toEqual(['Portão']);
    expect(input.value).toBe('Portão');
  });

  it('descarta nome vazio e restaura o nome atual no campo', () => {
    const fixture = TestBed.createComponent(CameraCardComponent);
    fixture.componentRef.setInput('camera', CAMERA);
    fixture.detectChanges();

    const emitted: string[] = [];
    fixture.componentInstance.labelChange.subscribe((label: string) => emitted.push(label));

    const input = fixture.nativeElement.querySelector('.camera-name') as HTMLInputElement;
    input.value = '   ';
    input.dispatchEvent(new Event('change'));

    expect(emitted).toEqual([]);
    expect(input.value).toBe('Camera 01');
  });
});

describe('CameraCardComponent seleção', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CameraCardComponent],
      providers: [{ provide: CameraStreamService, useValue: { connect: () => NEVER } }],
    });
  });

  function createCard() {
    const fixture = TestBed.createComponent(CameraCardComponent);
    fixture.componentRef.setInput('camera', CAMERA);
    fixture.detectChanges();
    const selected: string[] = [];
    fixture.componentInstance.selected.subscribe((id: string) => selected.push(id));
    return { host: fixture.nativeElement as HTMLElement, selected };
  }

  it('seleciona ao clicar no card ou pressionar Enter/Espaço nele', () => {
    const { host, selected } = createCard();

    host.click();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(selected).toEqual(['1', '1', '1']);
  });

  it('não seleciona ao digitar no campo de nome', () => {
    const { host, selected } = createCard();
    const input = host.querySelector('.camera-name') as HTMLInputElement;

    input.click();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(selected).toEqual([]);
  });
});

describe('CameraCardComponent tela cheia', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CameraCardComponent],
      providers: [{ provide: CameraStreamService, useValue: { connect: () => NEVER } }],
    });
  });

  it('alterna tela cheia via fallback quando requestFullscreen não está disponível e sai com Escape', () => {
    const fixture = TestBed.createComponent(CameraCardComponent);
    fixture.componentRef.setInput('camera', CAMERA);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('.fullscreen-button') as HTMLButtonElement;
    const selected: string[] = [];
    fixture.componentInstance.selected.subscribe((id: string) => selected.push(id));

    button.click();
    fixture.detectChanges();

    expect(host.classList.contains('fullscreen')).toBe(true);
    expect(button.textContent?.trim()).toBe('Sair');
    expect(selected).toEqual([]);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(host.classList.contains('fullscreen')).toBe(false);
    expect(button.textContent?.trim()).toBe('Tela cheia');
  });
});
