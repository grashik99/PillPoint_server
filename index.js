const cors = require("cors");
const morgan = require("morgan");
require("dotenv").config();

app.use(cors());
app.use(morgan("dev"));