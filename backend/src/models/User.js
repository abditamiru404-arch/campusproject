import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const User = sequelize.define(
  "Phase1User",
  {
    user_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    username: {
      type: DataTypes.STRING(80),
      allowNull: false,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    full_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    role_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    college_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("active", "suspended", "inactive"),
      allowNull: false,
      defaultValue: "active",
    },
  },
  {
    tableName: "sis_users",
    freezeTableName: true,
    timestamps: true,
    indexes: [
      { fields: ["role_id"] },
      { fields: ["college_id"] },
      { fields: ["department_id"] },
      { fields: ["status"] },
    ],
    hooks: {
      async beforeValidate(user) {
        if (!user.role_id) return;
        const RoleModel = sequelize.models.Phase1Role;
        if (!RoleModel) return;
        const role = await RoleModel.findByPk(user.role_id);
        if (!role) return;

        if (role.role_name === "college_registrar" && !user.college_id) {
          throw new Error("college_registrar must be assigned to a valid college_id");
        }
        if (
          ["department_head", "faculty", "student"].includes(role.role_name) &&
          !user.department_id
        ) {
          throw new Error(`${role.role_name} must be assigned to a valid department_id`);
        }
      },
    },
  }
);
