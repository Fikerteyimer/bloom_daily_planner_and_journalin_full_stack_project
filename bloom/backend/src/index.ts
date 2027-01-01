import { app } from "./app.js";
import { config } from "./config.js";
import { connect } from "./db.js";

try {
  await connect();
} catch (error) {
  console.error("Could not connect to MongoDB. Is it running, and is MONGODB_URI correct?");
  console.error(error);
  process.exit(1);
}
app.listen(config.port, () => console.log(`Bloom API listening on http://localhost:${config.port}`));
