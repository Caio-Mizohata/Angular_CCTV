import { TestBed } from '@angular/core/testing';

import { CAMERA_LABEL_MAX_LENGTH } from '../constants/camera.constants';
import { CameraStateService } from './camera-state.service';

describe('CameraStateService labels', () => {
  let state: CameraStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    state = TestBed.inject(CameraStateService);
  });

  const labelOf = (id: string) => state.cameras().find((camera) => camera.id === id)?.label;

  it('usa o nome padrão derivado do id quando nenhum nome foi definido', () => {
    expect(labelOf('1')).toBe('Camera 01');
    expect(labelOf('7')).toBe('Camera 07');
  });

  it('guarda o nome editado sem alterar as outras câmeras', () => {
    state.setCameraLabel('2', 'Recepção');

    expect(labelOf('2')).toBe('Recepção');
    expect(labelOf('1')).toBe('Camera 01');
  });

  it('remove espaços e limita o tamanho do nome', () => {
    state.setCameraLabel('3', `   ${'x'.repeat(CAMERA_LABEL_MAX_LENGTH + 10)}   `);

    expect(labelOf('3')).toBe('x'.repeat(CAMERA_LABEL_MAX_LENGTH));
  });

  it('nome vazio volta ao padrão', () => {
    state.setCameraLabel('4', 'Portão');
    state.setCameraLabel('4', '   ');

    expect(labelOf('4')).toBe('Camera 04');
  });
});
