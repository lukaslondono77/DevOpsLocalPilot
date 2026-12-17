   // public/script.js
   document.getElementById('userForm').addEventListener('submit', async (event) => {
     event.preventDefault();
     const name = document.getElementById('name').value;
     const email = document.getElementById('email').value;

     const response = await fetch('http://localhost:3000/users', {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
       },
       body: JSON.stringify({ name, email }),
     });

     const newUser = await response.json();
     displayUser(newUser);
     document.getElementById('name').value = '';
     document.getElementById('email').value = '';
   });

   async function fetchUsers() {
     const response = await fetch('http://localhost:3000/users');
     const users = await response.json();
     users.forEach(displayUser);
   }

   function displayUser(user) {
     const usersDiv = document.getElementById('users');
     const userDiv = document.createElement('div');
     userDiv.className = 'user';
     userDiv.textContent = `Name: ${user.name}, Email: ${user.email}`;
     usersDiv.appendChild(userDiv);
   }

   fetchUsers();
   