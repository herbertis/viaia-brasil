export type AuthProvider = 'email' | 'google' | 'github';
export type PlanId = 'free' | 'plus' | 'pro';
export type BillingCycle = 'monthly' | 'annual';
export type AccountStatus = 'active' | 'blocked';

export interface ViaIAUser {
  id: string;
  name: string;
  email: string;
  provider: AuthProvider;
  avatarInitials: string;
  plan: PlanId;
  billingCycle: BillingCycle;
  status: AccountStatus;
  signedInAt: string;
}

export interface RegisteredAccount {
  id: string;
  name: string;
  email: string;
  provider: AuthProvider;
  passwordHash?: string;
  plan: PlanId;
  billingCycle: BillingCycle;
  status: AccountStatus;
  createdAt: string;
  lastActiveAt: string;
}

const ACTIVE_USER_KEY = 'viaia_auth_user_v1';
const LOCAL_ACCOUNTS_KEY = 'viaia_local_accounts_v1';

export const PLAN_LABELS: Record<PlanId, string> = {
  free: 'Grátis',
  plus: 'ViaIA Plus',
  pro: 'ViaIA Pro',
};

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'VI';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function simpleHash(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function readLocalAccounts(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.email === 'string')
      .map((item) => ({
        id: item.id || `usr-${Date.now()}`,
        name: item.name || 'Viajante ViaIA',
        email: String(item.email).toLowerCase(),
        provider: (item.provider as AuthProvider) || 'email',
        passwordHash: item.passwordHash,
        plan: (item.plan as PlanId) || 'free',
        billingCycle: (item.billingCycle as BillingCycle) || 'monthly',
        status: (item.status as AccountStatus) || 'active',
        createdAt: item.createdAt || new Date().toISOString(),
        lastActiveAt: item.lastActiveAt || item.createdAt || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: RegisteredAccount[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota issues
  }
}

function upsertRegisteredAccount(acc: RegisteredAccount): void {
  const accounts = readLocalAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === acc.email.toLowerCase());
  if (idx >= 0) {
    accounts[idx] = {
      ...accounts[idx],
      ...acc,
      passwordHash: acc.passwordHash ?? accounts[idx].passwordHash,
      createdAt: accounts[idx].createdAt,
    };
  } else {
    accounts.unshift(acc);
  }
  writeLocalAccounts(accounts);
}

export function listRegisteredAccounts(): RegisteredAccount[] {
  return readLocalAccounts();
}

export function loadSavedUser(): ViaIAUser | null {
  try {
    const raw = localStorage.getItem(ACTIVE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ViaIAUser>;
    if (!parsed.email || !parsed.name || !parsed.id) return null;

    // Sincroniza status/plano caso o Admin tenha alterado no registro
    const accounts = readLocalAccounts();
    const matched = accounts.find(
      (a) => a.email.toLowerCase() === parsed.email?.toLowerCase()
    );

    return {
      id: matched?.id || parsed.id,
      name: matched?.name || parsed.name,
      email: matched?.email || parsed.email,
      provider: matched?.provider || parsed.provider || 'email',
      avatarInitials: getInitials(matched?.name || parsed.name),
      plan: matched?.plan || parsed.plan || 'free',
      billingCycle: matched?.billingCycle || parsed.billingCycle || 'monthly',
      status: matched?.status || parsed.status || 'active',
      signedInAt: parsed.signedInAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveUser(user: ViaIAUser): void {
  try {
    localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
  upsertRegisteredAccount({
    id: user.id,
    name: user.name,
    email: user.email.toLowerCase(),
    provider: user.provider,
    plan: user.plan,
    billingCycle: user.billingCycle,
    status: user.status || 'active',
    createdAt: user.signedInAt || new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  });
}

export function clearUser(): void {
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore
  }
}

export function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): { user?: ViaIAUser; error?: string } {
  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const password = params.password;

  if (!cleanName) {
    return { error: 'Informe seu nome completo para criar a conta.' };
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { error: 'Informe um endereço de e-mail válido.' };
  }
  if (password.length < 6) {
    return { error: 'A senha precisa ter pelo menos 6 caracteres.' };
  }

  const accounts = readLocalAccounts();
  if (accounts.some((acc) => acc.email.toLowerCase() === cleanEmail)) {
    return { error: 'Já existe uma conta cadastrada com este e-mail. Tente entrar.' };
  }

  const nowIso = new Date().toISOString();
  const newAcc: RegisteredAccount = {
    id: `usr-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    name: cleanName,
    email: cleanEmail,
    provider: 'email',
    passwordHash: simpleHash(`${cleanEmail}:${password}`),
    plan: 'free',
    billingCycle: 'monthly',
    status: 'active',
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };

  writeLocalAccounts([newAcc, ...accounts]);

  const user: ViaIAUser = {
    id: newAcc.id,
    name: newAcc.name,
    email: newAcc.email,
    provider: 'email',
    avatarInitials: getInitials(newAcc.name),
    plan: 'free',
    billingCycle: 'monthly',
    status: 'active',
    signedInAt: nowIso,
  };
  saveUser(user);
  return { user };
}

export function signInWithEmail(params: {
  email: string;
  password: string;
}): { user?: ViaIAUser; error?: string } {
  const cleanEmail = params.email.trim().toLowerCase();
  const password = params.password;

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { error: 'Informe um endereço de e-mail válido.' };
  }
  if (!password) {
    return { error: 'Digite sua senha para entrar.' };
  }

  const accounts = readLocalAccounts();
  const existing = accounts.find((acc) => acc.email.toLowerCase() === cleanEmail);

  if (existing) {
    if (existing.passwordHash) {
      const expectedHash = simpleHash(`${cleanEmail}:${password}`);
      if (existing.passwordHash !== expectedHash) {
        return {
          error: 'Senha incorreta para este e-mail. Verifique ou use "Esqueci minha senha".',
        };
      }
    }
    const user: ViaIAUser = {
      id: existing.id,
      name: existing.name,
      email: existing.email,
      provider: existing.provider,
      avatarInitials: getInitials(existing.name),
      plan: existing.plan,
      billingCycle: existing.billingCycle,
      status: existing.status,
      signedInAt: new Date().toISOString(),
    };
    saveUser(user);
    return { user };
  }

  const inferredName = cleanEmail
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const nowIso = new Date().toISOString();
  const createdAcc: RegisteredAccount = {
    id: `usr-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    name: inferredName || 'Viajante ViaIA',
    email: cleanEmail,
    provider: 'email',
    passwordHash: simpleHash(`${cleanEmail}:${password}`),
    plan: 'free',
    billingCycle: 'monthly',
    status: 'active',
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };
  writeLocalAccounts([createdAcc, ...accounts]);

  const user: ViaIAUser = {
    id: createdAcc.id,
    name: createdAcc.name,
    email: createdAcc.email,
    provider: 'email',
    avatarInitials: getInitials(createdAcc.name),
    plan: 'free',
    billingCycle: 'monthly',
    status: 'active',
    signedInAt: nowIso,
  };
  saveUser(user);
  return { user };
}

export function signInWithProvider(params: {
  provider: 'google' | 'github';
  name: string;
  email: string;
}): ViaIAUser {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName =
    params.name.trim() || (params.provider === 'google' ? 'Conta Google' : 'Conta GitHub');
  const accounts = readLocalAccounts();
  const existing = accounts.find((a) => a.email.toLowerCase() === cleanEmail);

  const user: ViaIAUser = {
    id: existing?.id || `usr-${params.provider}-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    provider: params.provider,
    avatarInitials: getInitials(cleanName),
    plan: existing?.plan || 'free',
    billingCycle: existing?.billingCycle || 'monthly',
    status: existing?.status || 'active',
    signedInAt: new Date().toISOString(),
  };
  saveUser(user);
  return user;
}

export function adminUpdateAccountPlan(
  email: string,
  plan: PlanId,
  billingCycle?: BillingCycle
): ViaIAUser | null {
  const cleanEmail = email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);
  if (idx >= 0) {
    accounts[idx] = {
      ...accounts[idx],
      plan,
      billingCycle: billingCycle || accounts[idx].billingCycle,
      lastActiveAt: new Date().toISOString(),
    };
    writeLocalAccounts(accounts);
  }
  const active = loadSavedUser();
  if (active && active.email.toLowerCase() === cleanEmail) {
    const synced: ViaIAUser = {
      ...active,
      plan,
      billingCycle: billingCycle || active.billingCycle,
    };
    try {
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(synced));
    } catch {
      // ignore
    }
    return synced;
  }
  return active;
}

export function adminToggleAccountStatus(email: string): ViaIAUser | null {
  const cleanEmail = email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);
  let nextStatus: AccountStatus = 'active';
  if (idx >= 0) {
    nextStatus = accounts[idx].status === 'blocked' ? 'active' : 'blocked';
    accounts[idx] = {
      ...accounts[idx],
      status: nextStatus,
      lastActiveAt: new Date().toISOString(),
    };
    writeLocalAccounts(accounts);
  }
  const active = loadSavedUser();
  if (active && active.email.toLowerCase() === cleanEmail) {
    const synced: ViaIAUser = { ...active, status: nextStatus };
    try {
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(synced));
    } catch {
      // ignore
    }
    return synced;
  }
  return active;
}

export function adminCreateSubscriber(params: {
  name: string;
  email: string;
  provider: AuthProvider;
  plan: PlanId;
}): { account?: RegisteredAccount; error?: string } {
  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
    return { error: 'Informe nome e e-mail válidos para cadastrar.' };
  }
  const accounts = readLocalAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
    return { error: 'Este e-mail já está cadastrado.' };
  }
  const nowIso = new Date().toISOString();
  const created: RegisteredAccount = {
    id: `usr-adm-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    name: cleanName,
    email: cleanEmail,
    provider: params.provider,
    plan: params.plan,
    billingCycle: params.plan === 'free' ? 'monthly' : 'annual',
    status: 'active',
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };
  writeLocalAccounts([created, ...accounts]);
  return { account: created };
}

export function adminDeleteSubscriber(email: string): ViaIAUser | null {
  const cleanEmail = email.trim().toLowerCase();
  const accounts = readLocalAccounts().filter(
    (a) => a.email.toLowerCase() !== cleanEmail
  );
  writeLocalAccounts(accounts);
  const active = loadSavedUser();
  if (active && active.email.toLowerCase() === cleanEmail) {
    clearUser();
    return null;
  }
  return active;
}
