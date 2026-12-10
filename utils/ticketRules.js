// Fixed lists used by every controller, so the allowed values are written once
const STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

// Decides if a user may open one ticket: admin all, agent the assigned ones, customer their own
const canSeeTicket = (user, ticket) => {
    if (user.role === 'admin') {
        return true;
    }
    if (user.role === 'agent') {
        return ticket.ASSIGNED_TO === user.id;
    }
    return ticket.USER_ID === user.id;
};

module.exports = {
    STATUSES,
    PRIORITIES,
    canSeeTicket
};
