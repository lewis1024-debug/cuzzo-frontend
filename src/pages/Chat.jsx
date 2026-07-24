import { useState } from 'react';

export default function Chat({ match, onBack }) {
  const [messages, setMessages] = useState([
    {id: 1, sender: 'them', text: "Hey! Love your profile 💼"},
    {id: 2, sender: 'me', text: "Thank youu! You too 😊"}
  ]);
  const [input, setInput] = useState('');

  const sendMessage = () => {
    if(input.trim() === '') return;
    setMessages([...messages, {id: Date.now(), sender: 'me', text: input}]);
    setInput('');
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      display: 'flex',
      flexDirection: 'column',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial'
    }}>
      {/* Header */}
      <div style={{
        background: 'white',
        padding: '20px',
        display: 'flex',
        alignItems: 'center',
        boxShadow: '0 4px 15px rgba(0,0,0,0.1)'
      }}>
        <button onClick={onBack} style={{fontSize: '24px', border: 'none', background: 'none', cursor: 'pointer'}}>←</button>
        <img src={match.photo} style={{width: '45px', height: '45px', borderRadius: '50%', marginLeft: '15px'}}/>
        <h3 style={{margin: '0 0 0 15px', color: '#1e3a8a'}}>{match.name}</h3>
      </div>

      {/* Messages */}
      <div style={{flex: 1, padding: '20px', overflowY: 'auto'}}>
        {messages.map(msg => (
          <div key={msg.id} style={{
            display: 'flex',
            justifyContent: msg.sender === 'me'? 'flex-end' : 'flex-start',
            marginBottom: '15px'
          }}>
            <div style={{
              background: msg.sender === 'me'? '#2563eb' : 'white',
              color: msg.sender === 'me'? 'white' : '#1e3a8a',
              padding: '12px 18px',
              borderRadius: '20px',
              maxWidth: '70%',
              boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
            }}>
              {msg.text}
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div style={{
        background: 'white',
        padding: '15px',
        display: 'flex',
        gap: '10px'
      }}>
        <input 
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyPress={e => e.key === 'Enter' && sendMessage()}
          placeholder="Type a message..."
          style={{
            flex: 1,
            padding: '12px 18px',
            borderRadius: '25px',
            border: '2px solid #e2e8f0',
            outline: 'none',
            fontSize: '15px'
          }}
        />
        <button 
          onClick={sendMessage}
          style={{
            background: '#2563eb',
            color: 'white',
            border: 'none',
            borderRadius: '50%',
            width: '50px',
            height: '50px',
            fontSize: '20px',
            cursor: 'pointer'
          }}
        >
          ➤
        </button>
      </div>
    </div>
  );
}