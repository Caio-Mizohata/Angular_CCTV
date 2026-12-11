export const CAMERA_CANVAS_WIDTH: number = 1280;
export const CAMERA_CANVAS_HEIGHT: number = 720;

// Espelhadas em backend/src/schemas/camera_schemas.py.
export const CAMERA_LABEL_MAX_LENGTH: number = 40;
export const CAMERA_URL_MAX_LENGTH: number = 2048;
export const RTSP_URL_PATTERN: RegExp = /^rtsps?:\/\/[^\s/?#]+\S*$/i;

export const CAMERAS_API_PATH: string = '/api/cameras';
