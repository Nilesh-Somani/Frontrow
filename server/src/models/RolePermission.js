import mongoose from "mongoose";

const rolePermissionSchema = new mongoose.Schema(
    {
        role: {
            type: String,
            required: true,
            unique: true,
            enum: ["user"],
        },
        system: {
            type: Boolean,
            default: true,
        },
        permissions: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: true,
    }
);

export default mongoose.model("RolePermission", rolePermissionSchema);
