import {sequelize} from "../config/db.js";
import { DataTypes } from "sequelize";

export const StudentPersonalDetails = sequelize.define("StudentPersonalDetails", {
    id: {
        primaryKey: true,
        autoIncrement: true,
        type: DataTypes.INTEGER
    },
    studentPersonal_id: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },  
    student_id: {
        type: DataTypes.STRING,
        allowNull: false
    },
    parent_name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    parent_contact: {
        type: DataTypes.STRING,
        allowNull: false,
        validate:{
            is: /^(\+?\d{1,4}[\s-]?)?\d{7,12}$/
        }
    },
    address: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    emergency_contact: {
        type: DataTypes.STRING,
        allowNull: false,
        validate:{
            is: /^(\+?\d{1,4}[\s-]?)?\d{7,12}$/
        }
    },
    adharCard_number: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    }
}, {
    tableName: "studentpersonaldetails",
    freezeTableName: true
});
