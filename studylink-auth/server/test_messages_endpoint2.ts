async function testMessagesEndpoint() {
  const cookie = "refreshToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2IiwiZW1haWwiOiJyYXluZWpvc2h1YS50ZXJtb3NvQGNhcnN1LmVkdS5waCIsInJvbGUiOiJib3RoIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTUzMjExNDcsImV4cCI6MTc5NTkyNTk0N30.UJNbElOZHa72mirBibCm1XWSs5a7OaFLtjvyAiyIGkI; accessToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2IiwiZW1haWwiOiJyYXluZWpvc2h1YS50ZXJtb3NvQGNhcnN1LmVkdS5waCIsInJvbGUiOiJib3RoIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NTMyMTE0NywiZXhwIjoxNzk1MzIyMDQ3fQ.2ZoUo7PQEJASDrllEkbBRjMvgCaOXWpAh4rebecr-6o"

  try {
    const response = await fetch('http://localhost:3001/api/conversations/1/messages', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookie,
      },
      credentials: 'include',
    })

    console.log('Status:', response.status)
    console.log('Status Text:', response.statusText)

    const contentType = response.headers.get('content-type')
    console.log('Content-Type:', contentType)

    if (contentType?.includes('application/json')) {
      const data = await response.json()
      console.log('Response:', JSON.stringify(data, null, 2))
    } else {
      const text = await response.text()
      console.log('Response Text:', text)
    }
  } catch (error) {
    console.error('Error:', error)
  }
}

testMessagesEndpoint()