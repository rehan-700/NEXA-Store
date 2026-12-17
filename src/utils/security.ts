const DISPOSABLE_EMAIL_DOMAIN_LIST = [
  '10mail.org',
  '10minutemail.co.uk',
  '10minutemail.com',
  '10minutemail.net',
  '1secmail.com',
  '1secmail.net',
  '1secmail.org',
  '20minutemail.com',
  '33mail.com',
  'anonaddy.com',
  'binkmail.com',
  'bobmail.info',
  'burnermail.io',
  'chacuo.net',
  'crazymailing.com',
  'discard.email',
  'discardmail.com',
  'discardmail.de',
  'disposable-email.ml',
  'disposableemailaddresses.com',
  'disposablemail.com',
  'dispostable.com',
  'dodgit.com',
  'dropmail.me',
  'e4ward.com',
  'emailfake.com',
  'emailondeck.com',
  'emailtemporal.org',
  'emkei.cz',
  'emlhub.com',
  'emlpro.com',
  'ephemail.net',
  'etranquil.com',
  'fake-box.com',
  'fakeinbox.com',
  'fakemail.fr',
  'fakemail.net',
  'fakemailgenerator.com',
  'filzmail.com',
  'fudgerub.com',
  'getairmail.com',
  'getnada.com',
  'gishpuppy.com',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'harakirimail.com',
  'hidzz.com',
  'hmamail.com',
  'hulapla.de',
  'ieh-mail.de',
  'imails.info',
  'inboxalias.com',
  'inboxbear.com',
  'inboxdesign.me',
  'inboxes.com',
  'incognitomail.org',
  'instant-mail.de',
  'instantemailaddress.com',
  'jetable.org',
  'jnxjn.com',
  'kasmail.com',
  'klassmaster.com',
  'klzlk.com',
  'koszmail.pl',
  'kurzepost.de',
  'letthemeatspam.com',
  'linshiyouxiang.net',
  'lol.ovpn.to',
  'lookugly.com',
  'lr78.com',
  'mail-temporaire.fr',
  'mail.by',
  'mail7.io',
  'mailback.com',
  'mailcatch.com',
  'maildrop.cc',
  'maildu.de',
  'maileater.com',
  'mailexpire.com',
  'mailforspam.com',
  'mailfreeonline.com',
  'mailfs.com',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'mailinator2.com',
  'mailismagic.com',
  'mailme.ir',
  'mailme.lv',
  'mailmetrash.com',
  'mailmoat.com',
  'mailnator.com',
  'mailnesia.com',
  'mailnull.com',
  'mailsac.com',
  'mailscrap.com',
  'mailshell.com',
  'mailsiphon.com',
  'mailslite.com',
  'mailtemp.info',
  'mailtothis.com',
  'mailzi.ru',
  'mailzilla.com',
  'mbx.cc',
  'meltmail.com',
  'mintemail.com',
  'misterpinball.de',
  'moakt.cc',
  'moakt.co',
  'moakt.com',
  'mohmal.com',
  'mohmal.im',
  'mohmal.in',
  'msa.minsmail.com',
  'mt2014.com',
  'mt2015.com',
  'mvrht.net',
  'my10minutemail.com',
  'mytemp.email',
  'mytempmail.com',
  'mytrashmail.com',
  'nada.email',
  'nada.ltd',
  'nepwk.com',
  'nervmich.net',
  'nervtmich.net',
  'netmails.net',
  'netzidiot.de',
  'neverbox.com',
  'no-spam.ws',
  'nobulk.com',
  'noclickemail.com',
  'nogmailspam.info',
  'nomail.xl.cx',
  'nomail2me.com',
  'nospam4.us',
  'nospamfor.us',
  'notmailinator.com',
  'nowmymail.com',
  'nurfuerspam.de',
  'objectmail.com',
  'obobbo.com',
  'oneoffemail.com',
  'onewaymail.com',
  'oopi.org',
  'ordinaryamerican.net',
  'otherinbox.com',
  'ovpn.to',
  'owlpic.com',
  'pookmail.com',
  'proxymail.eu',
  'putthisinyourspamdatabase.com',
  'quickinbox.com',
  'rcpt.at',
  'recode.me',
  'recursor.net',
  'rhyta.com',
  'rmqkr.net',
  'rppkn.com',
  'rtrtr.com',
  'safe-mail.net',
  'safetymail.info',
  'safetypost.de',
  'sandelf.de',
  'saynotospams.com',
  'selfdestructingmail.com',
  'sendspamhere.com',
  'sharklasers.com',
  'shieldedmail.com',
  'shiftmail.com',
  'shitmail.me',
  'shitmail.org',
  'shortmail.net',
  'sibmail.com',
  'sinnlos-mail.de',
  'siteposter.net',
  'skeefmail.com',
  'slaskpost.se',
  'slopsbox.com',
  'smellfear.com',
  'snakemail.com',
  'sneakemail.com',
  'snkmail.com',
  'sofort-mail.de',
  'sogetthis.com',
  'soodonims.com',
  'spam.la',
  'spam4.me',
  'spamavert.com',
  'spambob.net',
  'spambob.org',
  'spambog.com',
  'spambog.de',
  'spambog.ru',
  'spambox.us',
  'spamcannon.com',
  'spamcannon.net',
  'spamcero.com',
  'spamcorptastic.com',
  'spamcowboy.com',
  'spamcowboy.net',
  'spamcowboy.org',
  'spamday.com',
  'spamex.com',
  'spamfree24.com',
  'spamfree24.de',
  'spamfree24.eu',
  'spamfree24.info',
  'spamfree24.net',
  'spamfree24.org',
  'spamgourmet.com',
  'spamherelots.com',
  'spamhereplease.com',
  'spamhole.com',
  'spamify.com',
  'spaminator.de',
  'spamkill.info',
  'spaml.com',
  'spammotel.com',
  'spamobox.com',
  'spamspot.com',
  'spamthis.co.uk',
  'spamthisplease.com',
  'supergreatmail.com',
  'supermailer.jp',
  'suremail.info',
  'teleworm.us',
  'temp-mail.de',
  'temp-mail.io',
  'temp-mail.org',
  'temp-mail.ru',
  'tempail.com',
  'tempalias.com',
  'tempe-mail.com',
  'tempemail.biz',
  'tempemail.co.za',
  'tempemail.com',
  'tempemail.net',
  'tempinbox.co.uk',
  'tempinbox.com',
  'tempmail.co',
  'tempmail.de',
  'tempmail.eu',
  'tempmail.it',
  'tempmail.net',
  'tempmail.org',
  'tempmail.us',
  'tempmail2.com',
  'tempmailaddress.com',
  'tempmailo.com',
  'tempr.email',
  'tempsky.com',
  'thankyou2010.com',
  'thisisnotmyrealemail.com',
  'throwawayemailaddress.com',
  'throwawaymail.com',
  'tilien.com',
  'tmail.ws',
  'tmailinator.com',
  'tmailor.com',
  'tmpmail.net',
  'tmpmail.org',
  'tradermail.info',
  'trash-amil.com',
  'trash-mail.at',
  'trash-mail.com',
  'trash-mail.de',
  'trash2009.com',
  'trashemail.de',
  'trashmail.at',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashmail.org',
  'trashymail.com',
  'trbvm.com',
  'tyldd.com',
  'uggsrock.com',
  'upliftnow.com',
  'uplipht.com',
  'venompen.com',
  'veryrealemail.com',
  'viditag.com',
  'webm4il.info',
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'wetrainbayarea.com',
  'wh4f.org',
  'whatsaas.com',
  'whyspam.me',
  'willselfdestruct.com',
  'winemaven.info',
  'wronghead.com',
  'wuzup.net',
  'xagloo.com',
  'xemaps.com',
  'xents.com',
  'xmaily.com',
  'xoxy.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'yuurok.com',
  'zehnminutenmail.de',
  'zippymail.info',
  'zoemail.org',
] as const;

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>(DISPOSABLE_EMAIL_DOMAIN_LIST);

const RESERVED_OR_FAKE_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.org',
  'test.net',
  'fake.com',
  'fakeemail.com',
  'invalid.com',
  'localhost',
  'mail.test',
]);

const RESERVED_TLDS = new Set(['test', 'invalid', 'local', 'localhost', 'example', 'arpa', 'onion']);

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function extractEmailDomain(email: string): string {
  const normalized = email.trim().toLowerCase();
  const atIdx = normalized.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === normalized.length - 1) return '';
  return normalized.slice(atIdx + 1);
}

export function isDisposableOrFakeEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const domain = extractEmailDomain(normalized);
  if (!domain) return true;

  const tld = domain.split('.').pop() || '';
  if (RESERVED_TLDS.has(tld) || !/^[a-z]{2,24}$/.test(tld)) {
    return true;
  }

  if (RESERVED_OR_FAKE_DOMAINS.has(domain) || DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return true;
  }

  // Catch subdomains of disposable or example providers (e.g. sub.mailinator.com)
  const parts = domain.split('.');
  for (let i = 1; i < parts.length - 1; i += 1) {
    const parentDomain = parts.slice(i).join('.');
    if (DISPOSABLE_EMAIL_DOMAINS.has(parentDomain) || RESERVED_OR_FAKE_DOMAINS.has(parentDomain)) {
      return true;
    }
  }

  // Reject obvious burner domain name patterns
  if (
    /^(temp-?mail|trash-?mail|fake-?mail|burner-?mail|throwaway|10min|guerrilla|maildrop|yopmail|mailinator)/.test(
      domain,
    )
  ) {
    return true;
  }

  return false;
}

export function isValidRealEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 200) return false;
  if (!STRICT_EMAIL_REGEX.test(normalized)) return false;

  const [local, domain] = normalized.split('@');
  if (!local || !domain || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;

  if (isDisposableOrFakeEmail(normalized)) return false;

  return true;
}

const FAKE_TEXT_TOKENS = new Set([
  'test',
  'testing',
  'tester',
  'fake',
  'dummy',
  'sample',
  'asdf',
  'asdfgh',
  'qwerty',
  'zxcvbn',
  'none',
  'null',
  'na',
  'n/a',
  'unknown',
  'nothing',
  'xyz',
  'abc',
  'abcd',
  '1234',
  '12345',
  '123456',
  'address',
  'street',
  'city',
  'state',
  'area',
]);

export function isPlausibleTextField(
  raw: string,
  options: { minLength?: number; maxLength?: number; requireLetter?: boolean } = {},
): boolean {
  const minLength = options.minLength ?? 2;
  const maxLength = options.maxLength ?? 240;
  const requireLetter = options.requireLetter ?? true;
  const trimmed = raw.trim();

  if (trimmed.length < minLength || trimmed.length > maxLength) return false;
  if (requireLetter && !/[a-zA-Z]/.test(trimmed)) return false;

  const lower = trimmed.toLowerCase().replace(/[^a-z0-9/]+/g, '');
  if (FAKE_TEXT_TOKENS.has(trimmed.toLowerCase()) || FAKE_TEXT_TOKENS.has(lower)) {
    return false;
  }

  // Reject keyboard-mashing or repeated single character (e.g. aaaaaa, 111111)
  if (/(.)\1{4,}/.test(trimmed.toLowerCase())) {
    return false;
  }

  return true;
}

export function isPlausiblePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[+0-9\s\-()]{10,20}$/.test(trimmed)) return false;

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return false;

  // Reject all repeating digits (0000000000, 9999999999)
  if (/^(\d)\1{9,}$/.test(digits)) return false;

  const core10 = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;

  // Reject trivial ascending/descending sequences
  if (
    core10 === '1234567890' ||
    core10 === '0123456789' ||
    core10 === '9876543210' ||
    core10 === '0987654321' ||
    /^(\d)\1{9}$/.test(core10)
  ) {
    return false;
  }

  // For standard 10-digit (or +91) Indian mobile numbers, require valid starting digit [6-9]
  if (core10.length === 10 && !/^[6-9][0-9]{9}$/.test(core10)) {
    return false;
  }

  return true;
}

const BLOCKED_PIN_CODES = new Set([
  '111111',
  '222222',
  '333333',
  '444444',
  '555555',
  '666666',
  '777777',
  '888888',
  '123456',
  '654321',
  '123123',
]);

export function isValidIndianPinCode(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[1-8][0-9]{5}$/.test(trimmed)) return false;
  if (BLOCKED_PIN_CODES.has(trimmed)) return false;
  return true;
}

const FAKE_PAYMENT_REF_PREFIXES = [
  'test',
  'fake',
  'paid',
  'done',
  'payment',
  'sample',
  'dummy',
  'none',
  'null',
  'asdf',
  'qwer',
  'utr123',
  'ref123',
];

export function validatePaymentReference(raw: string): { valid: boolean; cleaned: string; reason?: string } {
  const cleaned = raw.trim();
  if (cleaned.length < 10 || cleaned.length > 64) {
    return {
      valid: false,
      cleaned,
      reason: 'Enter a valid 10–64 character UPI UTR or bank transaction reference ID.',
    };
  }
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      reason: 'Transaction reference may contain only letters, numbers, hyphens, and underscores.',
    };
  }
  const digitCount = (cleaned.match(/[0-9]/g) || []).length;
  if (digitCount < 6) {
    return {
      valid: false,
      cleaned,
      reason: 'A genuine UTR / transaction ID must include at least 6 numeric digits.',
    };
  }

  const lower = cleaned.toLowerCase();
  if (FAKE_PAYMENT_REF_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return {
      valid: false,
      cleaned,
      reason: 'Enter your genuine bank or UPI UTR transaction number.',
    };
  }

  // Reject repeating single character or obvious sequential dummy numbers
  if (
    /(.)\1{6,}/.test(lower) ||
    lower.includes('0123456789') ||
    lower.includes('1234567890') ||
    lower.includes('9876543210')
  ) {
    return {
      valid: false,
      cleaned,
      reason: 'That transaction reference appears to be a placeholder. Please verify the UTR in your payment app.',
    };
  }

  return { valid: true, cleaned };
}

/**
 * Strips internal Firestore diagnostics JSON (`{"error":...,"authInfo":...}`) and Firebase token internals
 * so sensitive account metadata (`userId`, `email`, `path`, `providerInfo`) never renders in user-facing UI.
 */
export function getSafeErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw.trim()) return fallback;

  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (parsed && typeof parsed.error === 'string') {
        const inner = parsed.error.toLowerCase();
        if (inner.includes('missing or insufficient permissions') || inner.includes('permission-denied')) {
          return 'You do not have permission to complete this action. Check your verified account role and try again.';
        }
        return 'Unable to complete this request right now. Please try again.';
      }
    } catch {
      return fallback;
    }
  }

  if (
    raw.includes('authInfo') ||
    raw.includes('FirebaseError:') ||
    raw.includes('Missing or insufficient permissions')
  ) {
    return 'Unable to complete this action due to insufficient permissions or session state.';
  }

  return raw;
}
