async function testMessagesEndpoint() {
  const cookie = "refreshToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2IiwiZW1haWwiOiJyYXluZWpvc2h1YS50ZXJtb3NvQGNhcnN1LmVkdS5waCIsInJvbGUiOiJib3RoIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTUzMTg1MjIsImV4cCI6MTc5NTkyMzMyMn0.TA4CaA6dqABCR10iAixGzCP4cr2Da5S9eefwEJFAvBo; accessToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2IiwiZW1haWwiOiJyYXluZWpvc2h1YS50ZXJtb3NvQGNhcnN1LmVkdS5waCIsInJvbGUiOiJib3RoIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NTMxODUyMiwiZXhwIjoxNzk1MzE5NDIyfQ.PTxc1SqP6idke4jBOUUTBRzxWHZck5ma6GRjVdVBD7o"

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