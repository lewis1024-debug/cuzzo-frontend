import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";

// NAVBAR COMPONENT
function Navbar() {
  return (
    <div style={{background: '#1e3a8a', color: 'white', padding: '15px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
      <h2 style={{margin: 0}}>CuzzoApp</h2>
      <div style={{display: 'flex', gap: '20px'}}>
        <Link to="/" style={{color: 'white', textDecoration: 'none'}}>Home</Link>
        <Link to="/dashboard" style={{color: 'white', textDecoration: 'none'}}>Dashboard</Link>
        <Link to="/about" style={{color: 'white', textDecoration: 'none'}}>About</Link>
      </div>
    </div>
  );
}

// HOME PAGE
function Home() {
  return (
    <div style={{padding: '80px 40px', textAlign: 'center', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white', minHeight: '400px'}}>
      <h1 style={{fontSize: '48px', margin: 0}}>Welcome to CuzzoApp</h1>
      <p style={{fontSize: '20px', margin: '20px 0'}}>Manage your people the easy way</p>
      <Link to="/dashboard" style={{background: 'white', color: '#667eea', padding: '15px 30px', borderRadius: '8px', textDecoration: 'none', fontWeight: 'bold', fontSize: '18px'}}>
        Go to Dashboard
      </Link>
    </div>
  );
}

// DASHBOARD PAGE - Your people list
function Dashboard() {
  const [people, setPeople] = useState([]);

  useEffect(() => {
    fetch("http://localhost:5500/person")
      .then(res => res.json())
      .then(data => setPeople(data))
      .catch(err => console.log(err))
  }, []);

  return (
    <div style={{padding: '30px 40px'}}>
      <div style={{background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', marginBottom: '30px'}}>
        <h3 style={{margin: 0, color: '#666', fontSize: '14px'}}>TOTAL PEOPLE</h3>
        <h1 style={{margin: '10px 0 0 0', fontSize: '40px', color: '#1e3a8a'}}>{people.length}</h1>
      </div>

      <h2 style={{color: '#333'}}>All People</h2>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginTop: '20px'}}>
        {people.length === 0 ? (
          <p>Loading...</p>
        ) : (
          people.map(person => (
            <div key={person.id} style={{background: 'white', padding: '25px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', borderLeft: '4px solid #3b82f6'}}>
              <div style={{display: 'flex', alignItems: 'center', gap: '15px'}}>
                <div style={{width: '50px', height: '50px', borderRadius: '50%', background: '#3b82f6', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 'bold'}}>
                  {person.full_name.charAt(0)}
                </div>
                <div>
                  <h3 style={{margin: 0, color: '#1e293b'}}>{person.full_name}</h3>
                  <p style={{margin: '5px 0 0 0', color: '#64748b', fontSize: '14px'}}>ID: {person.id}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ABOUT PAGE
function About() {
  return (
    <div style={{padding: '60px 40px', maxWidth: '800px', margin: '0 auto'}}>
      <h1>About CuzzoApp</h1>
      <p style={{fontSize: '18px', lineHeight: '1.8'}}>
        This is a fullstack app built with React + FastAPI + SQLite. 
        We can view, add, and manage people in our database.
        Built by Cuzzo 🔥
      </p>
    </div>
  );
}

// MAIN APP WITH ROUTES
function App() {
  return (
    <BrowserRouter>
      <div style={{background: '#f5f7fa', minHeight: '100vh', fontFamily: 'Segoe UI, Arial'}}>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;