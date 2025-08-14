// Import dependencies
const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

// Initialize Express app
const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// firebase admin setup
var admin = require("firebase-admin");

var serviceAccount = require("./firebase_secrate_key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  let idToken = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    idToken = authHeader.split("Bearer ")[1].trim();
  } else if (req.query && req.query.token) {
    idToken = req.query.token;
  }



  if (!idToken) return res.status(401).json({ error: "No ID token provided" });

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (err) {
    console.error("Token verification failed:", err);
    return res.status(401).json({ error: "Unauthorized - invalid or expired token" });
  }
}




const uri = process.env.MONGODB_URI;
// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

// Users Collection:
const usersCollection = client.db("PillPoint").collection("users");
const categoryCollection = client.db("PillPoint").collection("category");
const companyCollection = client.db("PillPoint").collection("company");
const medicineCollection = client.db("PillPoint").collection("medicine");


async function run() {
  try {
    await client.connect();

    app.get("/", (req, res) => {
      return res.send("Hello Sir")
    })

    // Create a user
    app.post('/users', async (req, res) => {

      const { email } = req.body;

      const existEmail = await usersCollection.findOne({ email })

      if (existEmail) {
        return res.send({ acknowledged: true, message: 'User already exists' });
      }

      const result = await usersCollection.insertOne(req.body);
      res.send(result)
    })

    // Update user information
    app.patch("/updateUser", async (req, res) => {
      const filter = { email: req.body.email }

      const updateDoc = {
        $set: {
          username: req.body.username,
          profilePicture: req.body.profilePicture,
        }
      }
      const result = await usersCollection.updateOne(filter, updateDoc)
      res.send(result)
    })

    // user information
    app.get("/user", verifyToken, async (req, res) => {
      const { email } = req.query;
      const result = await usersCollection.findOne({ email })
      res.send(result)
    })

    // All Users 
    app.get("/users", verifyToken, async (req, res) => {
      const { email } = req.query;

      const adminUser = await usersCollection.findOne({
        email: email,
        userType: "Admin"
      });

      if (!adminUser) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      const result = await usersCollection.find().toArray();
      res.send(result);
    })

    // Update User Type
    app.patch("/userType", verifyToken, async (req, res) => {
      const filter = { email: req.body.email }
      const updateType = {
        $set: {
          userType: req.body.UpdateUserType,
        }
      }
      const result = await usersCollection.updateOne(filter, updateType)
      res.send(result)
    })


    // Category APIs *********************************************************************************

    app.post("/category", verifyToken, async (req, res) => {
      const result = await categoryCollection.insertOne(req.body);
      res.send(result);
    })

    app.get("/categories", async (req, res) => {
      const result = await categoryCollection.find().toArray();
      res.send(result)
    })

    app.delete("/categories", async (req, res) => {
      const result = await categoryCollection.deleteOne({ _id: new ObjectId(req.query.id) })
      res.send(result)
    })


    // Company api ***********************************************************************************
    app.post("/company", verifyToken, async (req, res) => {
      const result = await companyCollection.insertOne(req.body);
      res.send(result)
    })

    app.get("/company", async (req, res) => {
      const result = await companyCollection.find().toArray();
      res.send(result)
    })


    // Medicine API *************************************************

    app.post("/medicine", verifyToken, async (req, res) => {
      const result = await medicineCollection.insertOne(req.body);
      res.send(result)
    })

    app.get("/medicines", async (req, res) => {
      const result = await medicineCollection.find().toArray();
      res.send(result)
    })

    













    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);


app.listen(port, () => {
  console.log(`✅ Server is running at http://localhost:${port}`);
});
