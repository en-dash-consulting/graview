/** Whether two lists of the host's members say the same seats, in the same order (`Store.knowSeats`). */
export const sameSeats = (one: readonly string[] | undefined, other: readonly string[] | undefined): boolean => one === other || (one !== undefined && other !== undefined && one.length === other.length && one.every((seat, at) => seat === other[at]));
