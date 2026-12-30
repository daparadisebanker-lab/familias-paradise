/** Which part of an invitation this device has already opened (no name, no secret). */
export const openedCookie = (id: string, approved: boolean) => ({
  name: `fp_inv_${id.slice(0, 8)}`,
  value: approved ? "momento" : "invitacion",
});
