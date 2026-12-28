import React from "react";
import DashboardChildPageTemplate from "../ui/Templates/DashboardChildPageTemplate";
import EventCard from "../ui/Cards/EventCard";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import { getUserRole } from "../utils/auth"; // adjust path if needed
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { getApiErrorMessage } from "../utils/apiError";

export default function Events() {
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const [events, setEvents] = useState([]); //fetched events will be store here
  const navigate = useNavigate();

  /* role state to check if user is admin */
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    /* ===== Get role from token ===== */
    const role = getUserRole();

    if (role === "Admin") {
      // ✅ case fixed
      setIsAdmin(true);
    }

    api
      .get("/api/event/course/")
      .then((res) => {
        setEvents(res.data);
      })
      .catch((error) => {
        showToast(getApiErrorMessage(error, "Events could not be loaded."), "error");
      });
  }, []);

  const handleEdit = (id) => {
    navigate(`/admin/Dashboard/EditEventAdmin/${id}`);
  };

  const handleDelete = (id) => {
    showConfirm({
      title: "Delete event",
      message: "The event is removed from the academic calendar for all users. This cannot be undone.",
      confirmLabel: "Delete event",
      tone: "danger",
      onConfirm: () => removeEvent(id),
    });
  };

  const removeEvent = (id) => {
    api
      .delete(`/api/event/${id}`)
      .then(() => {
        setEvents(events.filter((event) => event.event_id !== id));
        showToast("Event deleted successfully", "success")
      })
      .catch(() => {
        showToast("Failed to delete event", "error")
      });
  };

  return (
    <DashboardChildPageTemplate
      title="Event Schedule"
      desc="Stay updated with all upcoming college events and activities"
      width="max-w-7xl"
    >
      <div className="pb-10">
        {events.length === 0 ? (
          // ✅ EMPTY STATE UI
          <div
            className="flex flex-col items-center justify-center text-center py-16 px-4 rounded-lg border theme-transition
      bg-[var(--bg-secondary)] border-[var(--border-light)]"
          >
            <p className="text-lg font-semibold text-[var(--text-primary)]">
              No Events Available
            </p>

            <p className="text-sm mt-2 text-[var(--text-muted)]">
              There are currently no events scheduled. Please check back later.
            </p>
          </div>
        ) : (
          // ✅ EVENTS GRID
          <div className="gridDiv grid grid-cols-1 md:grid-cols-2 gap-6">
            {events.map((event) => (
              <EventCard
                key={event.event_id}
                event_id={event.event_id}
                category={event.category}
                title={event.title}
                description={event.description}
                date={event.event_date}
                time={event.event_time}
                location={event.location}
                attendees={event.attendees}
                isAdmin={isAdmin}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </DashboardChildPageTemplate>
  );
}
