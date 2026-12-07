import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { CAMERA_LABEL_MAX_LENGTH, CAMERA_URL_MAX_LENGTH, RTSP_URL_PATTERN } from '../../../../core/constants/camera.constants';
import { CameraConfigService, isValidRtspUrl } from '../../../../core/services/camera-config.service';

interface RowError {
  readonly cameraId: string;
  readonly message: string;
}

/** Não exibe o detalhe da API, que pode ecoar a URL. */
function describeError(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 0) {
    return 'Backend indisponível. Verifique se ele está rodando.';
  }
  if (error instanceof HttpErrorResponse && error.status === 422) {
    return 'Dados recusados pelo servidor. Confira a URL (rtsp:// ou rtsps://).';
  }
  if (error instanceof HttpErrorResponse && error.status === 404) {
    return 'Esta câmera não existe mais. Reabra as configurações.';
  }
  return 'Não foi possível salvar. Tente novamente.';
}

/** Botão e diálogo de cadastro das câmeras. */
@Component({
  selector: 'app-camera-settings',
  imports: [ReactiveFormsModule],
  templateUrl: './camera-settings.component.html',
  styleUrl: './camera-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CameraSettingsComponent {
  private readonly config = inject(CameraConfigService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly urlInput = viewChild.required<ElementRef<HTMLInputElement>>('newUrl');

  readonly cameras = this.config.cameras;
  readonly listState = this.config.state;
  readonly labelMaxLength = CAMERA_LABEL_MAX_LENGTH;
  readonly urlMaxLength = CAMERA_URL_MAX_LENGTH;

  readonly saving = signal(false);
  readonly addError = signal<string | null>(null);
  readonly rowError = signal<RowError | null>(null);

  readonly form = new FormGroup({
    label: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(CAMERA_LABEL_MAX_LENGTH)] }),
    url: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(CAMERA_URL_MAX_LENGTH), Validators.pattern(RTSP_URL_PATTERN)],
    }),
  });

  open(): void {
    this.dialog().nativeElement.showModal();
    if (this.listState() === 'error') {
      void this.config.reload();
    }
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  /** Clique fora do conteúdo fecha. */
  closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  async addCamera(): Promise<void> {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.addError.set(null);
    try {
      await this.config.addCamera(this.form.getRawValue());
      this.form.reset();
      // Foco na URL para cadastrar a próxima.
      this.urlInput().nativeElement.focus();
    } catch (error) {
      this.addError.set(describeError(error));
    } finally {
      this.saving.set(false);
    }
  }

  rowErrorFor(cameraId: string): string | null {
    const error = this.rowError();
    return error?.cameraId === cameraId ? error.message : null;
  }

  async rename(cameraId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    await this.runRow(cameraId, () => this.config.setLabel(cameraId, input.value));
    input.value = this.cameras().find((camera) => camera.id === cameraId)?.label ?? '';
  }

  /** Vazio mantém a URL atual; preenchido substitui a URL inteira. */
  async changeUrl(cameraId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const url = input.value.trim();
    if (!url) {
      return;
    }
    if (!isValidRtspUrl(url)) {
      this.rowError.set({ cameraId, message: 'URL inválida: use rtsp:// ou rtsps://. A anterior foi mantida.' });
      return;
    }

    if (await this.runRow(cameraId, () => this.config.setUrl(cameraId, url))) {
      input.value = '';
    }
  }

  async toggleStream(cameraId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!(await this.runRow(cameraId, () => this.config.setStreamEnabled(cameraId, input.checked)))) {
      input.checked = !input.checked;
    }
  }

  async remove(cameraId: string): Promise<void> {
    await this.runRow(cameraId, () => this.config.removeCamera(cameraId));
  }

  /** Executa a ação e mostra o erro na linha. Retorna se deu certo. */
  private async runRow(cameraId: string, action: () => Promise<void>): Promise<boolean> {
    try {
      await action();
      if (this.rowError()?.cameraId === cameraId) {
        this.rowError.set(null);
      }
      return true;
    } catch (error) {
      this.rowError.set({ cameraId, message: describeError(error) });
      return false;
    }
  }
}
