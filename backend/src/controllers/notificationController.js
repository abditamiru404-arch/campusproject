// Notification workflows.

import { Notification } from "../model/Notification.js";
import { sequelize } from "../config/db.js";
import { Student } from "../model/Student.js";
import { Faculty } from "../model/Faculty.js";
import { Admin } from "../model/Admin.js";
import { Class } from "../model/Class.js";
import { User } from "../model/User.js";
import { QueryTypes } from "sequelize";
import { isAdminUser, isFacultyUser, isStudentUser } from "../middleware/scopeMiddleware.js";

const notificationRole = (role) => {
  if (isAdminUser({ role })) return "Admin";
  if (isFacultyUser({ role })) return "Faculty";
  if (isStudentUser({ role })) return "Student";
  return null;
};

// Send a notification to the requested recipients.
export const sendNotification = async (req, res) => {
  try {
    const {
      title,
      message,
      receivers,
      receiver_role,
      class_id,
      section,
      target_type,
    } = req.body;

    const sender_uid = req.user.uid;
    const sender_role = notificationRole(req.user.role);
    const course_id = req.user.course_id;


    if (!title || !message || !target_type) {
      return res.status(400).json({
        success: false,
        message: "Title, message and target_type are required.",
      });
    }

    if (!["Admin", "Faculty"].includes(sender_role)) {
      return res.status(403).json({
        success: false,
        message: "Only Admin and Faculty can send notifications.",
      });
    }


    const senderUser = await User.findOne({
      where: { user_id: sender_uid },
      attributes: ["username"],
    });

    if (!senderUser) {
      return res.status(404).json({
        success: false,
        message: "Sender not found.",
      });
    }

    const senderUserName = senderUser.username;


    switch (target_type) {


      case "INDIVIDUAL": {

        if (!receivers || !Array.isArray(receivers) || receivers.length === 0) {
          return res.status(400).json({
            success: false,
            message: "receivers array is required for INDIVIDUAL.",
          });
        }

        const notificationsData = [];

        for (let r of receivers) {
          const { receiver_id, receiver_role } = r;

          if (!receiver_id || !receiver_role) continue;

          const canonicalReceiverRole = notificationRole(receiver_role);
          if (!canonicalReceiverRole) continue;

          let validReceiver = null;
          if (canonicalReceiverRole === "Student") {
            validReceiver = await Student.findOne({
              where: { student_id: receiver_id, course_id },
            });
          } else if (canonicalReceiverRole === "Faculty") {
            validReceiver = await Faculty.findOne({
              where: { faculty_id: receiver_id, course_id },
            });
          } else if (canonicalReceiverRole === "Admin") {
            validReceiver = await Admin.findOne({
              where: { admin_id: receiver_id, course_id },
            });
          }

          if (!validReceiver) continue;

          notificationsData.push({
            title,
            message,
            sender_id: senderUserName,
            sender_role,
            receiver_id,
            receiver_role: canonicalReceiverRole,
            course_id,
            target_type,
          });
        }

        if (notificationsData.length === 0) {
          return res.status(404).json({
            success: false,
            message: "No valid receivers found.",
          });
        }

        await Notification.bulkCreate(notificationsData);

        return res.status(201).json({
          success: true,
          message: "Notification sent to selected individuals.",
        });
      }


      case "CLASS": {

        if (!class_id) {
          return res.status(400).json({
            success: false,
            message: "class_id is required for CLASS.",
          });
        }

        const classIds = Array.isArray(class_id)
          ? class_id
          : [class_id];

        const notificationsData = [];

        for (let clsId of classIds) {
          const classExists = await Class.findOne({
            where: { class_id: clsId, course_id },
          });

          if (!classExists) continue;

          notificationsData.push({
            title,
            message,
            sender_id: senderUserName,
            sender_role,
            receiver_id: null,
            receiver_role: "Student",
            course_id,
            class_id: clsId,
            section: section || null,
            target_type,
          });
        }

        if (notificationsData.length === 0) {
          return res.status(404).json({
            success: false,
            message: "No valid classes found.",
          });
        }

        await Notification.bulkCreate(notificationsData);

        return res.status(201).json({
          success: true,
          message: "Notification sent to selected classes.",
        });
      }


      case "ROLE": {

        if (!receiver_role) {
          return res.status(400).json({
            success: false,
            message: "receiver_role is required for ROLE.",
          });
        }

        const canonicalReceiverRole = notificationRole(receiver_role);
        if (!canonicalReceiverRole) {
          return res.status(400).json({
            success: false,
            message: "Invalid receiver_role.",
          });
        }

        await Notification.create({
          title,
          message,
          sender_id: senderUserName,
          sender_role,
          receiver_id: null,
          receiver_role: canonicalReceiverRole,
          course_id,
          target_type,
        });

        return res.status(201).json({
          success: true,
          message: `Notification sent to role: ${canonicalReceiverRole}`,
        });
      }


      case "COURSE": {

        await Notification.create({
          title,
          message,
          sender_id: senderUserName,
          sender_role,
          receiver_id: null,
          receiver_role: null,
          course_id,
          target_type,
        });

        return res.status(201).json({
          success: true,
          message: `Notification sent to entire course ${course_id}`,
        });
      }


      default:
        return res.status(400).json({
          success: false,
          message: "Invalid target_type.",
        });
    }

  } catch (error) {
    console.error("Error sending notification:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};


export const getUserNotifications = async (req, res) => {
  try {
    const user_id = req.user.uid;
    const course_id = req.user.course_id;
    const user_role = notificationRole(req.user.role);

    if (!user_id || !user_role || !course_id) {
      return res.status(400).json({ message: "Invalid user credentials." });
    }

    // INDIVIDUAL notifications store the recipient's profile ID, not username.
    // Resolve it from the database instead of trusting a potentially stale JWT
    // claim; otherwise a missing profile could expose another user's inbox.
    let receiver_id = null;
    let class_id = null;

    if (user_role === "Student") {
      const student = await Student.findOne({
        where: { user_id, course_id },
        attributes: ["student_id", "class_pk"],
        include: [{ model: Class, attributes: ["class_id"] }],
      });
      receiver_id = student?.student_id || receiver_id;
      class_id = student?.Class?.class_id || null;
    } else if (user_role === "Faculty") {
      const faculty = await Faculty.findOne({
        where: { user_id, course_id },
        attributes: ["faculty_id"],
      });
      receiver_id = faculty?.faculty_id || receiver_id;
    } else if (user_role === "Admin") {
      const admin = await Admin.findOne({
        where: { user_id, course_id },
        attributes: ["admin_id"],
      });
      receiver_id = admin?.admin_id || receiver_id;
    }

    const notifications = await sequelize.query(
      `
      SELECT
        n.*,
        COALESCE(f.name, a.name, sender_user.username) AS sender_name
      FROM notifications n
      LEFT JOIN users sender_user
        ON sender_user.username = n.sender_id
      LEFT JOIN faculties f
        ON n.sender_role = 'Faculty'
        AND f.user_id = sender_user.user_id
        AND f.course_id = n.course_id
      LEFT JOIN admins a
        ON n.sender_role = 'Admin'
        AND a.user_id = sender_user.user_id
        AND a.course_id = n.course_id
      WHERE
        (n.target_type = 'COURSE' AND n.course_id = :course_id)
        OR (n.target_type = 'CLASS' AND n.class_id = :class_id AND n.course_id = :course_id)
        OR (n.target_type = 'ROLE' AND n.receiver_role = :role AND n.course_id = :course_id)
        OR (
          n.target_type = 'INDIVIDUAL'
          AND n.receiver_role = :role
          AND n.receiver_id = :receiver_id
          AND n.course_id = :course_id
        )
      ORDER BY n.created_at DESC
      `,
      {
        replacements: { course_id, role: user_role, receiver_id, class_id },
        type: QueryTypes.SELECT,
      },
    );

    return res.status(200).json({ notifications });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};



// List recipients in the sender's course for the notification form.

export const fetchAllUsersForNotification = async (req, res) => {
  try {
    const course_id = req.user.course_id;

    const allUsers = await sequelize.query(
      `
      SELECT student_id AS id, name, 'Student' AS role
      FROM students
      WHERE course_id = :course_id

      UNION ALL

      SELECT faculty_id AS id, name, 'Faculty' AS role
      FROM faculties
      WHERE course_id = :course_id

      UNION ALL

      SELECT admin_id AS id, name, 'Admin' AS role
      FROM admins
      WHERE course_id = :course_id
      `,
      {
        replacements: { course_id },
        type: QueryTypes.SELECT,
      }
    );

    res.status(200).json({
      allUsers, // Array of users with id, name, and role
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};
// List classes in the sender's course.
export const getAllClasses = async (req, res) => {
  try {

    const classes = await sequelize.query("SELECT class_id as id, section as role   FROM classes WHERE course_id = :course_id", {
      replacements: { course_id: req.user.course_id },
      type: QueryTypes.SELECT

    });
    res.status(200).json(classes);
  } catch (error) {
    console.error("getAllClasses error:", error);
    // Keep driver details out of error responses.
    res.status(500).json({ success: false, message: "Something went wrong while processing your request." });
  }
};
//the notifications send by the logged-in user 
export const getMySentNotifications = async (req, res) => {
  try {
    const { uid, role, course_id } = req.user;

    const user = await User.findOne({ where: { user_id: uid } });
    if (!user) return res.status(404).json({ message: "User not found" });
    const sender_role = notificationRole(role);
    if (!["Admin", "Faculty"].includes(sender_role)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const notifications = await Notification.findAll({
      where: {
        sender_id: user.username,
        sender_role,
        course_id,
      },
      order: [["created_at", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      count: notifications.length,
      notifications,
    });

  } catch (error) {
    console.error("Error fetching notifications:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
// Update a notification owned by the current user.
export const updateNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ where: { user_id: req.user.uid } });
    if (!user) return res.status(404).json({ message: "User not found" });
    const sender_role = notificationRole(req.user.role);
    const notification = await Notification.findOne({
      where: {
        id,
        sender_id: user.username,
        sender_role,
        course_id: req.user.course_id,
      },
    });
    if (!notification) {
      return res.status(404).json({
        message: "Notification not found or you are not authorized",
      });
    }

    const allowedFields = [
      "title",
      "message",
      "receiver_id",
      "receiver_role",
      "class_id",
      "section",
      "target_type",
    ];

    const updateData = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    await notification.update(updateData);

    res.json({
      message: "Notification updated successfully",
      notification,
    });

  } catch (error) {
    console.error("Error updating notification:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

// Delete a notification owned by the current user.
export const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findOne({ where: { user_id: req.user.uid } });
    if (!user) return res.status(404).json({ message: "User not found" });

    const notification = await Notification.findOne({
      where: {
        id,
        sender_id: user.username,
        sender_role: notificationRole(req.user.role),
        course_id: req.user.course_id,
      },
    });

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found or you are not authorized",
      });
    }

    await notification.destroy();

    res.json({
      message: "Notification deleted successfully",
    });

  } catch (error) {
    console.error("Error deleting notification:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
export const getNotificationById = async (req, res) => {
  try {
    const { id } = req.params;
    const { uid, role, course_id } = req.user;

    const user = await User.findOne({ where: { user_id: uid } });
    if (!user) return res.status(404).json({ message: "User not found" });

    const notification = await Notification.findOne({
      where: {
        id,
        sender_id: user.username,
        sender_role: notificationRole(role),
        course_id,
      },
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      notification,
    });

  } catch (error) {
    console.error("Error fetching notification:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};