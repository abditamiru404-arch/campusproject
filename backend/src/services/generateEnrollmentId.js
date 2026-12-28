import { Student  } from "../model/index.js";
import { Op } from "sequelize";

export const generateEnrollmentId = async(course_id)=>{
    //fetch the course name 

  
    //to check the course exists or not 
    if(!course_id) throw new Error('course id not provide');

 const courseName = course_id.replace(/\d+/g, "");

    //get the current year
    const year = new Date().getFullYear().toString().slice(-2);
    const prefix = `${year}${courseName}`; // to find the total  student 
    
    const latestStudent = await Student.findOne({
        where: {
            course_id,
            student_id: { [Op.startsWith]: prefix }
        },
        order: [["student_id", "DESC"]]
    });

    let nextNumber = 1;
    if (latestStudent && latestStudent.student_id) {
        const lastNumber = parseInt(latestStudent.student_id.slice(-3), 10);
        if (!isNaN(lastNumber)) {
            nextNumber = lastNumber + 1;
        }
    }

    const srNo = String(nextNumber).padStart(3, "0");
    const enrolmentId = `${year}${courseName}${srNo}`;

    return enrolmentId;
     
}
