// This is a changed version of Opensky. It keeps the name and says whose version
// it is next to the number. Updates come only from its own releases, because the
// original’s installer would replace the changes made here.
const edition = "RedRiver";
const repository = "RedRiveRR/opensky-redriver";
const versionName = (version) => version + " · " + edition;
module.exports = { repository, versionName };
