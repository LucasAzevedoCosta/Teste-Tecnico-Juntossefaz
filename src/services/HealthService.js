// Situação do app para o health check do Docker e do Render.
// Não chama os gateways pela rede (o Juntos Se Faz limita 120 req/min): só diz se estão configurados.
class HealthService {
  /** @param {{ health: { ping(): Promise<boolean> }, gateways?: { available(): Array<{id:string, enabled:boolean}> } }} deps */
  constructor({ health, gateways }) {
    this.health = health;
    this.gateways = gateways;
  }

  async check() {
    let db = 'ok';
    try {
      await this.health.ping();
    } catch {
      db = 'error';
    }

    const gateways = {};
    for (const g of this.gateways ? this.gateways.available() : []) {
      gateways[g.id] = g.enabled ? 'configured' : 'not_configured';
    }

    return { status: db === 'ok' ? 'ok' : 'degraded', app: 'ok', db, gateways };
  }
}

module.exports = HealthService;
