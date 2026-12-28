import { sequelize } from "../config/db.js";
import { DataTypes } from "sequelize";

export const Registrar = sequelize.define(
  "Registrar",
  {
    registrar_id: {
      type: DataTypes.STRING(30),
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    scope_type: {
      type: DataTypes.ENUM("CENTRAL", "COLLEGE"),
      allowNull: false,
      defaultValue: "COLLEGE",
    },
    college_id: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    full_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
      validate: {
        is: /^(\+?\d{1,4}[\s-]?)?\d{7,12}$/,
      },
    },
  },
  {
    tableName: "registrars",
    freezeTableName: true,
    timestamps: true,
    validate: {
      scopeMatchesCollege() {
        if (this.scope_type === "CENTRAL" && this.college_id) {
          throw new Error("Central Registrar must not be bound to a single college_id");
        }
        if (this.scope_type === "COLLEGE" && !this.college_id) {
          throw new Error("College Registrar must be assigned a college_id");
        }
      },
    },
  }
);
