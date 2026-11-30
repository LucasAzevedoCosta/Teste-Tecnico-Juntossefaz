function healthController({ health }) {
  return {
    async show(_req, res) {
      const result = await health.check();
      res.set('Cache-Control', 'no-store');
      res.status(result.status === 'ok' ? 200 : 503).json(result);
    },
  };
}

module.exports = { healthController };
