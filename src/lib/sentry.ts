import * as Sentry from '@sentry/react';

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

export const isSentryEnabled = Boolean(dsn && dsn.trim().length > 0);

export function initSentry(): void {
  if (!isSentryEnabled) return;

  Sentry.init({
    dsn,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 1.0,
    environment: import.meta.env.MODE,
    release: 'speakbeat@0.1.0',
  });
}

export function captureSpeakError(
  error: unknown,
  context: Record<string, string | number | boolean>
): void {
  if (isSentryEnabled) {
    Sentry.withScope((scope) => {
      Object.entries(context).forEach(([key, value]) => {
        scope.setExtra(key, value);
      });
      Sentry.captureException(error);
    });
  } else {
    console.error('[speakbeat error]', context, error);
  }
}

export function addPipelineBreadcrumb(
  stage: 'mic' | 'upload' | 'transcribe' | 'align' | 'share',
  message: string,
  data?: Record<string, string | number | boolean>
): void {
  if (isSentryEnabled) {
    Sentry.addBreadcrumb({
      category: `pipeline.${stage}`,
      message,
      level: 'info',
      data,
    });
  }
}
