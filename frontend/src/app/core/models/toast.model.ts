export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
  duration: number;
  remaining: number;
  timerId?: ReturnType<typeof setTimeout>;
  startedAt: number;
}
