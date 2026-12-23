// Was the page being rendered reached by back/forward? Set by hooks/useScrollPosition, read by
// pages that want to come back as they were left. In memory only: a reload starts clean.
let back = false;

export const arrivedByBack = () => back;
export const setArrivedByBack = (value: boolean) => { back = value; };
