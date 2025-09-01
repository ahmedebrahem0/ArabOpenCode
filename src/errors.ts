/** Actions the webview may offer next to an error. */
export type ErrorAction = 'retry' | 'changeModel' | 'login' | 'install' | 'choosePath' | 'logs' | 'newSession';
export interface FriendlyError { title: string; hint: string; detail?: string; actions: ErrorAction[]; }

export class AppError extends Error {
  constructor(readonly friendly: FriendlyError) { super(friendly.detail ?? friendly.title); }
}

export function messageOf(error: unknown): string { return error instanceof Error ? error.message : String(error); }

type RawError = { name?: unknown; data?: { message?: unknown; statusCode?: unknown } };

/** Maps an OpenCode `session.error` payload to an Arabic explanation. Response headers and bodies are never shown. */
export function describeProviderError(raw: unknown): FriendlyError {
  const error = (raw && typeof raw === 'object' ? raw : {}) as RawError;
  const name = typeof error.name === 'string' ? error.name : 'UnknownError';
  const status = typeof error.data?.statusCode === 'number' ? error.data.statusCode : undefined;
  const text = typeof error.data?.message === 'string' ? error.data.message : typeof raw === 'string' ? raw : '';
  const detail = [name, status, text.slice(0, 600)].filter(Boolean).join(' · ');

  if (name === 'ProviderAuthError' || status === 401 || /api key|unauthori[sz]ed/i.test(text)) {
    return { title: 'مفتاح المزود منتهي أو غير صحيح', hint: 'اعمل مفتاح جديد من موقع المزود وسجّله في OpenCode، وبعدها أعد الاتصال. أو اختار موديل من مزود تاني.', detail, actions: ['login', 'retry', 'changeModel'] };
  }
  if (status === 402 || /insufficient|credits?\b/i.test(text)) {
    return { title: 'الموديل ده محتاج رصيد', hint: 'اختار موديل مجاني من قائمة الموديلات، أو اشحن رصيد عند المزود.', detail, actions: ['changeModel'] };
  }
  if (status === 429 || /rate.?limit|too many requests|quota/i.test(text)) {
    return { title: 'وصلت لحد الاستخدام', hint: 'استنى شوية وجرب تاني، أو بدّل لموديل تاني.', detail, actions: ['changeModel'] };
  }
  if (/billing|payment/i.test(text)) return { title: 'المزود محتاج إعداد الدفع', hint: 'اختار موديل مجاني، أو راجع حسابك عند المزود.', detail, actions: ['changeModel'] };
  if (status === 403) return { title: 'المزود رفض الطلب', hint: 'حسابك مالوش صلاحية على الموديل ده. جرب موديل تاني.', detail, actions: ['changeModel', 'login'] };
  if (status === 404 || /model.*not (?:found|supported)|ModelNotFound/i.test(`${name} ${text}`)) {
    return { title: 'الموديل غير متاح', hint: 'ممكن يكون المزود شاله. اختار موديل تاني.', detail, actions: ['changeModel'] };
  }
  if (name === 'ContextOverflowError') return { title: 'المحادثة بقت أطول من قدرة الموديل', hint: 'ابدأ جلسة جديدة، أو اختار موديل سياقه أكبر.', detail, actions: ['newSession', 'changeModel'] };
  if (name === 'MessageOutputLengthError') return { title: 'الرد وصل لأقصى طول', hint: 'اطلب من الموديل يكمل، أو قسّم الطلب.', detail, actions: [] };
  if (status !== undefined && status >= 500) return { title: 'المزود عنده مشكلة دلوقتي', hint: 'جرب تاني بعد شوية، أو بدّل الموديل.', detail, actions: ['changeModel'] };
  return { title: 'حصل خطأ أثناء تنفيذ الطلب', hint: 'جرب تاني أو بدّل الموديل. التفاصيل موجودة في السجلات.', detail, actions: ['changeModel', 'logs'] };
}

export function connectionLost(detail?: string): FriendlyError {
  return { title: 'الاتصال بـ OpenCode انقطع', hint: 'محادثتك محفوظة. أعد الاتصال وكمّل من نفس المكان.', detail, actions: ['retry', 'logs'] };
}
