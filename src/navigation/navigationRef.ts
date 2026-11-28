import { createNavigationContainerRef, type ParamListBase } from '@react-navigation/native';

/** Lets code outside screens (e.g. notification taps) navigate */
export const navigationRef = createNavigationContainerRef<ParamListBase>();
