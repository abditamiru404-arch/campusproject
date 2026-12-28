import  {sequelize}  from "../config/db.js";
import { DataTypes } from "sequelize";

export const Role = sequelize.define("Role",{
    role_id:{
        type:DataTypes.STRING,
        primaryKey:true,
        unique:true,
        allowNull:false
    },
    role_name:{
        type:DataTypes.STRING,
        allowNull:false
    }
}, {
    tableName: "roles",
    freezeTableName: true
});

