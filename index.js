// Import dependencies
const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion } = require('mongodb');
require('dotenv').config();

// Initialize Express app
const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());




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


async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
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













    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


// Start server
app.listen(port, () => {
  console.log(`✅ Server is running at http://localhost:${port}`);
});
