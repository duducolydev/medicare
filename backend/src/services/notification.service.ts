import { Notification, NotifType } from '../models/notification.model';
import { User } from '../models/user.model';

export async function pushNotif(
  recipientId: string,
  type:        NotifType,
  title:       string,
  message:     string,
  link?:       string,
): Promise<void> {
  await Notification.create({ recipient: recipientId, type, title, message, link });
}

export async function pushToRole(
  role:    string,
  type:    NotifType,
  title:   string,
  message: string,
  link?:   string,
): Promise<void> {
  const users = await User.find({ role, isActive: true }).select('_id').lean();
  if (!users.length) return;
  await Notification.insertMany(
    users.map(u => ({ recipient: u._id, type, title, message, link })),
  );
}

export async function pushToRoles(
  roles:   string[],
  type:    NotifType,
  title:   string,
  message: string,
  link?:   string,
): Promise<void> {
  const users = await User.find({ role: { $in: roles }, isActive: true }).select('_id').lean();
  if (!users.length) return;
  await Notification.insertMany(
    users.map(u => ({ recipient: u._id, type, title, message, link })),
  );
}
