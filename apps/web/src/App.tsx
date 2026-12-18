import { useState } from 'react';
import { Lobby, type LobbyChoice } from './lobby/Lobby.tsx';
import { TablePage } from './lobby/TablePage.tsx';

export function App() {
  const [choice, setChoice] = useState<LobbyChoice | null>(null);
  return choice ? <TablePage choice={choice} onExit={() => setChoice(null)} /> : <Lobby onStart={setChoice} />;
}
