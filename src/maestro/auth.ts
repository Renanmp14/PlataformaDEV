import axios from 'axios';
import { Agent as HttpsAgent } from 'node:https';
import type { AuthConfig } from '../config/env.schema.js';

/**
 * Resolve o Bearer token de um ambiente a partir da sua config de auth.
 *
 *  - mode "token":        usa o token direto.
 *  - mode "serviceToken": troca o serviceToken por um Bearer no authApiUrl.
 *                         (espelha studio-replication: AuthClient.exchangeServiceToken)
 *  - mode "none":         sem token.
 *
 * O endpoint de troca pode variar entre instalacoes; por isso e configuravel
 * via SERVICE_TOKEN_EXCHANGE_PATH (default abaixo).
 */
const EXCHANGE_PATH = process.env.SERVICE_TOKEN_EXCHANGE_PATH ?? '/api/v1/auth/service-token';

export async function resolveBearer(
  auth: AuthConfig,
  insecureTLS = false,
): Promise<string | null> {
  if (auth.mode === 'none') return null;

  if (auth.mode === 'token') {
    if (!auth.token) {
      throw new Error('auth.mode="token" mas o campo auth.token esta vazio.');
    }
    return auth.token;
  }

  // serviceToken
  if (!auth.serviceToken) {
    throw new Error('auth.mode="serviceToken" mas o campo auth.serviceToken esta vazio.');
  }
  if (!auth.authApiUrl) {
    throw new Error('auth.mode="serviceToken" exige auth.authApiUrl preenchido.');
  }

  const url = auth.authApiUrl.replace(/\/$/, '') + EXCHANGE_PATH;
  const { data } = await axios.post(
    url,
    { serviceToken: auth.serviceToken },
    insecureTLS ? { httpsAgent: new HttpsAgent({ rejectUnauthorized: false }) } : undefined,
  );
  const token = data?.token ?? data?.accessToken ?? data;
  if (typeof token !== 'string' || !token) {
    throw new Error(`Troca de service token nao retornou um token valido (${url}).`);
  }
  return token;
}
