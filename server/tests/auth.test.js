import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key_12345";
process.env.JWT_SECRET = JWT_SECRET;

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-auth\.com$/ });
    await mongoose.connection.close();
});

test("Auth: Password hashing & user creation", async () => {
    const rawPassword = "SecurePassword123!";
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const user = await User.create({
        userId: "auth_test_user_" + Date.now(),
        email: `test_${Date.now()}@test-auth.com`,
        password: hashedPassword,
        role: "user",
        profile: {
            firstName: "John",
            lastName: "Doe",
        },
    });

    assert.ok(user._id, "User should have an ID");
    assert.equal(user.role, "user");

    const passwordMatches = await bcrypt.compare(rawPassword, user.password);
    assert.ok(passwordMatches, "Bcrypt password match verification should succeed");

    const wrongPasswordMatches = await bcrypt.compare("WrongPass", user.password);
    assert.equal(wrongPasswordMatches, false, "Wrong password should fail");
});

test("Auth: JWT generation and verification", async () => {
    const user = await User.create({
        userId: "jwt_test_user_" + Date.now(),
        email: `jwt_${Date.now()}@test-auth.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Org", lastName: "Admin" },
    });

    const token = jwt.sign(
        { id: user._id, role: user.role },
        JWT_SECRET,
        { expiresIn: "1h" }
    );

    assert.ok(typeof token === "string", "Token should be a string");

    const decoded = jwt.verify(token, JWT_SECRET);
    assert.equal(decoded.id, user._id.toString());
    assert.equal(decoded.role, "organizer");
});
