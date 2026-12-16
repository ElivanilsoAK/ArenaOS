/**
 * Converte erros técnicos (Firebase, rede, autenticação, permissões, JSON)
 * em mensagens curtas, claras e amigáveis em português para o usuário final.
 */
export function toFriendlyErrorMessage(
  err: unknown,
  fallback = 'Não foi possível concluir esta ação. Tente novamente em instantes.'
): string {
  if (!err) return fallback;

  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code.toLowerCase()
      : '';

  const rawMessage =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
          ? (err as { message: string }).message
          : '';

  const combined = `${rawCode} ${rawMessage}`.toLowerCase();

  // Autenticação Google
  if (combined.includes('popup-closed-by-user') || combined.includes('cancelled-popup-request')) {
    return 'O login com o Google foi cancelado. Tente novamente quando quiser entrar.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Seu navegador bloqueou a janela de login. Permita pop-ups para entrar com sua conta Google.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'Este endereço ainda não está liberado para login. Tente novamente mais tarde.';
  }
  if (combined.includes('auth/')) {
    return 'Não foi possível validar seu acesso com o Google. Tente entrar novamente.';
  }

  // Permissões e segurança
  if (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions') ||
    combined.includes('unauthorized') ||
    combined.includes('forbidden')
  ) {
    return 'Você não tem permissão para fazer esta alteração. Verifique se está conectado na conta organizadora.';
  }

  // Rede / offline / timeout
  if (
    combined.includes('network-request-failed') ||
    combined.includes('failed to fetch') ||
    combined.includes('unavailable') ||
    combined.includes('offline') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('timeout')
  ) {
    return 'Sem conexão com a internet no momento. Assim que o sinal voltar, tudo será sincronizado automaticamente.';
  }

  // Quotas e limites
  if (combined.includes('resource-exhausted') || combined.includes('quota')) {
    return 'O serviço está temporariamente ocupado. Aguarde alguns segundos e tente novamente.';
  }

  // Documento não encontrado
  if (combined.includes('not-found') || combined.includes('no document to update')) {
    return 'Este registro não foi encontrado ou já foi removido.';
  }

  // Arquivo / backup inválido
  if (
    combined.includes('unexpected token') ||
    combined.includes('syntaxerror') ||
    combined.includes('json')
  ) {
    return 'O arquivo escolhido não é uma cópia válida de torneio. Verifique e tente novamente.';
  }

  // Nunca exibir JSON serializado ou mensagens técnicas em inglês
  const trimmed = rawMessage.trim();
  if (
    !trimmed ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    /(firebase|firestore|auth\/|permission|network|fetch|exception|error:|undefined|null|cannot read|typeerror|referenceerror)/i.test(
      trimmed
    )
  ) {
    return fallback;
  }

  return trimmed;
}
