// Import dependencies
const express = require('express');
const cors = require('cors');
const Stripe = require('stripe')
const fs = require('fs');
const PDFDocument = require('pdfkit');
const path = require('path')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

// Initialize Express app
const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Payment api
const stripe = new Stripe(process.env.STRIPE_SEC_KEY);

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
const ordersCollection = client.db("PillPoint").collection("orders");
const bannerCollection = client.db("PillPoint").collection("banner");


async function run() {
  try {
    await client.connect();

    app.get("/", (req, res) => {
      return res.send("Hello Sir This from PillPoint")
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

    app.get("/medicineByCate", async (req, res) => {
      const { category } = req.query;
      const filter = { category: category }
      const result = await medicineCollection.find(filter).toArray()
      res.send(result)
    })

    // medicine count 
    app.get("/medicineCountsByCategory", async (req, res) => {
      try {
        const result = await medicineCollection.aggregate([
          {
            $group: {
              _id: "$category", // Group by category name
              count: { $sum: 1 } // Count number of docs
            }
          }
        ]).toArray();

        res.send(result);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Error fetching data" });
      }
    });


    // Cart APIs



    app.put("/addtoCart", verifyToken, async (req, res) => {
      const { userEmail, medicineId, cartQuantity } = req.body;

      try {
        // check if medicine already in cart
        const user = await usersCollection.findOne({
          email: userEmail,
          "cart.medicineId": medicineId,
        });

        let result;
        if (user) {
          // medicine already in cart → update quantity
          result = await usersCollection.updateOne(
            { email: userEmail, "cart.medicineId": medicineId },
            { $inc: { "cart.$.cartQuantity": cartQuantity } } // increase quantity
          );
        } else {
          // not in cart → push new item
          result = await usersCollection.updateOne(
            { email: userEmail },
            { $push: { cart: { medicineId, cartQuantity } } }
          );
        }

        res.send({ success: true, result });
      } catch (error) {
        res.status(500).send({ success: false, error: error.message });
      }
    });


    app.post("/cart/medicines", async (req, res) => {
      try {
        const cartItems = req.body;

        // Convert cart medicineId strings to ObjectId
        const ids = cartItems.map(item => ObjectId.createFromHexString(item.medicineId));

        // Get medicines matching those ids
        const medicines = await medicineCollection.find({
          _id: { $in: ids }
        }).toArray();

        // Merge medicine details + quantity from cart
        const merged = medicines.map(med => {
          const cartItem = cartItems.find(
            item => item.medicineId === med._id.toString()
          );
          return { ...med, cartQuantity: cartItem?.cartQuantity || 0 };
        });

        res.send(merged);
      } catch (error) {
        res.status(500).send({ error: error.message });
      }
    });


    app.put("/user/cart/remove", async (req, res) => {
      const { email, productId } = req.body;
      const result = await usersCollection.updateOne({ email }, {
        $pull: {
          cart: { medicineId: productId }
        }
      })
      res.send(result)
    })

    // Clear cart
    app.put("/clear-cart", async (req, res) => {
      try {
        const { email } = req.body; // or from req.user if using JWT

        if (!email) {
          return res.status(400).send({ message: "Email is required" });
        }

        const result = await usersCollection.updateOne(
          { email },
          { $set: { cart: [] } }
        );

        if (result.modifiedCount > 0) {
          res.send({ success: true, message: "Cart cleared successfully" });
        } else {
          res.send({ success: false, message: "Cart was already empty or user not found" });
        }
      } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: "Internal server error" });
      }
    });






    // stripe API
    app.post("/create-payment-intent", async (req, res) => {
      try {
        const { amount } = req.body; // amount in cents (e.g. $10 = 1000)

        const paymentIntent = await stripe.paymentIntents.create({
          amount,
          currency: "usd",
          payment_method_types: ["card"],
        });

        res.send({
          clientSecret: paymentIntent.client_secret,
        });
      } catch (error) {
        res.status(500).send({ error: error.message });
      }
    });

    // oders api

    app.post("/orders", async (req, res) => {
      const { email, amount, transactionId, items, status } = req.body;

      // Save order in MongoDB
      const order = { email, amount, transactionId, status, items, createdAt: new Date() };
      await ordersCollection.insertOne(order);

      // Ensure invoices folder exists
      const invoicesDir = path.join(process.cwd(), "invoices");
      if (!fs.existsSync(invoicesDir)) fs.mkdirSync(invoicesDir, { recursive: true });

      const filePath = path.join(invoicesDir, `invoice_${transactionId}.pdf`);
      const doc = new PDFDocument({ size: "A4", margin: 50 });

      // Pipe to file
      doc.pipe(fs.createWriteStream(filePath));

      // ----- Header -----
      doc
        .image(path.join(process.cwd(), "assets/logo.png"), 50, 45, { width: 50 }) // optional logo
        .fillColor("#444444")
        .fontSize(20)
        .text("PillPoint Pharmacy", 110, 57)
        .fontSize(10)
        .text("123 Main Street, Dhaka, Bangladesh", 200, 65, { align: "right" })
        .text("Phone: +880 123 456 789", 200, 80, { align: "right" })
        .text("Email: support@pillpoint.com", 200, 95, { align: "right" })
        .moveDown();

      // Invoice title
      doc
        .fontSize(20)
        .text("INVOICE", { align: "center" })
        .moveDown();

      // Customer info
      doc
        .fontSize(12)
        .text(`Transaction ID: ${transactionId}`)
        .text(`Customer Email: ${email}`)
        .text(`Date: ${new Date().toLocaleDateString()}`)
        .moveDown();

      // ----- Table Header -----
      doc.fontSize(12);
      const tableTop = 200;
      const itemCodeX = 50;
      const descriptionX = 100;
      const quantityX = 300;
      const unitPriceX = 370;
      const lineTotalX = 450;

      doc.text("No", itemCodeX, tableTop, { bold: true });
      doc.text("Item", descriptionX, tableTop);
      doc.text("Qty", quantityX, tableTop);
      doc.text("Unit Price", unitPriceX, tableTop);
      doc.text("Total", lineTotalX, tableTop);

      let i = 0;
      let position = tableTop + 25;
      let subtotal = 0;

      items.forEach((item) => {
        i++;
        const itemTotal = item.cartQuantity * item.perUnitPrice;
        subtotal += itemTotal;

        doc.text(i, itemCodeX, position);
        doc.text(item.itemName, descriptionX, position);
        doc.text(item.cartQuantity, quantityX, position);
        doc.text(`Tk: ${item.perUnitPrice}`, unitPriceX, position);
        doc.text(`Tk: ${itemTotal}`, lineTotalX, position);

        position += 20;
      });

      // ----- Totals -----
      const tax = subtotal * 0.05; // example 5% tax
      const grandTotal = subtotal + tax;

      doc
        .fontSize(12)
        .text(`Subtotal: Tk: ${subtotal.toFixed(2)}`, { align: "right" })
        .text(`Tax (5%): Tk: ${tax.toFixed(2)}`, { align: "right" })
        .text(`Total: Tk: ${grandTotal.toFixed(2)}`, { align: "right" })
        .moveDown();

      // Footer
      doc
        .fontSize(12)
        .fillColor("gray")
        .text(
          "Thank you for your purchase! We hope to see you again.",
          50,
          700,
          { align: "center", width: 500 }
        );

      doc.end();

      res.send({ success: true, message: "Professional invoice generated", invoiceUrl: `/invoices/invoice_${transactionId}.pdf` });
    });

    app.get("/allOrders", async (req, res) => {
      const result = await ordersCollection.find().toArray()
      res.send(result)
    })

    // Accept Payment

    app.patch("/orders/:id/toggle", async (req, res) => {
      const { id } = req.params;
      const user = await ordersCollection.findOne({ _id: new ObjectId(id) });

      const result = await ordersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: true } }
      );

      res.send({ success: true, result });
    });

    // 4. Serve invoices statically
    app.use("/invoices", express.static(path.join(process.cwd(), "invoices")));



    // Banner Api
    app.post("/bannerReq", async (req, res) => {
      try {
        const medicineId = req.body._id;
        if (!medicineId) {
          return res.status(400).json({ message: "Medicine ID is required" });
        }

        // Check if the medicine ID is already in the banner collection
        const existing = await bannerCollection.findOne({ id: medicineId });

        if (existing) {
          return res.status(200).json({ status: "already have", data: existing });
        }

        // If not exists, insert
        const bannerItem = {
          id: medicineId,
          approval: false,
          createdAt: new Date(),
        };

        const result = await bannerCollection.insertOne(bannerItem);

        res.status(201).json({ status: "added", data: result });
      } catch (err) {
        console.error("Error inserting banner:", err);
        res.status(500).json({ message: "Failed to insert banner" });
      }
    });

    app.get("/banners", async (req, res) => {
      const result = await bannerCollection.find().toArray();
      res.send(result);
    })

    app.patch("/bannerReq/:id/approval", async (req, res) => {
      try {
        const bannerId = req.params.id;

        // Find the banner item
        const bannerItem = await bannerCollection.findOne({ _id: new ObjectId(bannerId) });

        if (!bannerItem) {
          return res.status(404).json({ message: "Banner item not found" });
        }

        // Toggle approval
        const updated = await bannerCollection.updateOne(
          { _id: new ObjectId(bannerId) },
          { $set: { approval: !bannerItem.approval } }
        );

        res.json({ success: true, updated: { ...bannerItem, approval: !bannerItem.approval } });
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Failed to toggle approval" });
      }
    });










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
