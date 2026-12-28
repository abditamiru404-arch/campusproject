'use strict';

module.exports = {
  async up(queryInterface, DataTypes) {
    // 1. Attendance: add 'Excused' status & composite unique index
    await queryInterface.changeColumn('attendances', 'status', {
      type: DataTypes.ENUM('Present', 'Absent', 'Late', 'Excused'),
      allowNull: false,
    });
    await queryInterface.addIndex('attendances', ['student_id', 'subject_id', 'class_id', 'date', 'lecture_no'], {
      unique: true,
      name: 'uq_attendance_session',
    });

    // 2. Departments: add department_code & head_faculty_id
    await queryInterface.addColumn('departments', 'department_code', {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    });
    await queryInterface.addColumn('departments', 'head_faculty_id', {
      type: DataTypes.STRING,
      allowNull: true,
    });

    // 3. Subjects: add description
    await queryInterface.addColumn('subjects', 'description', {
      type: DataTypes.TEXT,
      allowNull: true,
    });

    // 4. Students: add academic_status
    await queryInterface.addColumn('students', 'academic_status', {
      type: DataTypes.ENUM('Active', 'Probation', 'Graduated', 'Withdrawn'),
      allowNull: false,
      defaultValue: 'Active',
    });
  },

  async down(queryInterface, DataTypes) {
    await queryInterface.removeColumn('students', 'academic_status');
    await queryInterface.removeColumn('subjects', 'description');
    await queryInterface.removeColumn('departments', 'head_faculty_id');
    await queryInterface.removeColumn('departments', 'department_code');
    await queryInterface.removeIndex('attendances', 'uq_attendance_session');
    await queryInterface.changeColumn('attendances', 'status', {
      type: DataTypes.ENUM('Present', 'Absent', 'Late'),
      allowNull: false,
    });
  },
};
