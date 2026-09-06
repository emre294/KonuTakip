import React, { createContext, useContext } from 'react'; const SubscriptionContext = createContext({ isPremium: true }); export const SubscriptionProvider = ({ children }) => <SubscriptionContext.Provider value={{ isPremium: true }}>{children}</SubscriptionContext.Provider>; export const useSubscription = () => ({ isPremium: true });

