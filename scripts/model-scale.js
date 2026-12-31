// The scale a real AI points in, measured as in the app and kept for one run.
// OPENSKY_SCALE=grid or pixels skips that, to compare the two.
const { measure, Scales } = require("../app/calibrate");

function modelScale(Client, key, service) {
  const forced = process.env.OPENSKY_SCALE;
  if (forced && !["grid", "pixels"].includes(forced))
    throw Error("OPENSKY_SCALE is grid or pixels");
  let saved = {};
  const scales = new Scales({
    read: () => saved,
    write: (next) => (saved = next),
  });
  return {
    options: forced
      ? { scale: forced }
      : {
          scaleOf: (model) =>
            scales.find(service.provider, model, () =>
              measure(Client, key, { ...service, model }),
            ),
        },
    result: () =>
      forced ||
      Object.values(saved)
        .map(({ scale, weak }) => scale + (weak ? ", weak" : ""))
        .join(),
  };
}
module.exports = { modelScale };
