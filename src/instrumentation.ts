// Rotinas periódicas do servidor (uma instância): encerra testes vencidos e envia lembretes.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const run = async () => {
    try {
      const { runSubscriptionMaintenance } = await import("@/lib/plans");
      const r = await runSubscriptionMaintenance();
      if (r.expired || r.reminded) console.log(`[assinaturas] testes encerrados: ${r.expired}, lembretes: ${r.reminded}`);
    } catch (e) {
      console.error("[assinaturas] erro na rotina:", (e as Error).message);
    }
  };
  setTimeout(run, 60_000);
  setInterval(run, 6 * 60 * 60_000).unref?.();
}
