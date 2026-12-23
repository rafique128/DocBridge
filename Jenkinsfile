pipeline {
    agent any

    environment {
        IMAGE_NAME = 'rafiquekazi/docbridge-sample'
        CONTAINER_NAME = 'docbridge-sample'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'GitHub source code downloaded successfully.'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build -t ${IMAGE_NAME}:latest ./backend
                '''
            }
        }

        // This job can run at the same time as Jenkinsfile.public.
        // It uses its own test container name (docbridge-test) and port (18000),
        // and it waits up to 120 s for the container to answer /health, because
        // two Docker starts at the same time can make startup slower.
        stage('Test Application') {
            steps {
                sh '''
                    set -e
                    docker rm -f docbridge-test || true
                    docker run -d \
                        --name docbridge-test \
                        -p 18000:8000 \
                        ${IMAGE_NAME}:latest

                    for i in $(seq 1 60); do
                        if [ "$(docker inspect -f '{{.State.Running}}' docbridge-test 2>/dev/null)" != "true" ]; then
                            echo "Test container stopped before it was ready."
                            break
                        fi
                        if curl -fsS --max-time 3 http://localhost:18000/health; then
                            echo "Application health check passed."
                            docker rm -f docbridge-test
                            exit 0
                        fi
                        sleep 2
                    done

                    echo "Test container did not become ready in time."
                    docker logs docbridge-test || true
                    docker rm -f docbridge-test || true
                    exit 1
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-jenkins',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        set +x
                        echo "$DOCKER_PASS" | docker login \
                            -u "$DOCKER_USER" --password-stdin

                        docker push ${IMAGE_NAME}:latest

                        docker logout
                    '''
                }
            }
        }

        stage('Deploy to Private Cloud') {
            steps {
                sh '''
                    docker rm -f ${CONTAINER_NAME} || true

                    docker run -d \
                        --name ${CONTAINER_NAME} \
                        --restart unless-stopped \
                        -p 8000:8000 \
                        ${IMAGE_NAME}:latest
                '''
            }
        }

        stage('Verify Deployment') {
            steps {
                sh '''
                    set -e

                    for i in $(seq 1 45); do
                        if [ "$(docker inspect -f '{{.State.Running}}' ${CONTAINER_NAME} 2>/dev/null)" != "true" ]; then
                            echo "Deployed container stopped before it was ready."
                            break
                        fi
                        if curl -fsS --max-time 3 http://localhost:8000/health; then
                            echo "Deployment successful!"
                            exit 0
                        fi
                        sleep 2
                    done

                    echo "Deployment did not become ready in time."
                    docker logs ${CONTAINER_NAME} || true
                    exit 1
                '''
            }
        }
    }

    post {
        success {
            echo 'CI/CD PIPELINE COMPLETED SUCCESSFULLY!'
        }

        failure {
            echo 'CI/CD PIPELINE FAILED. Check Jenkins console logs.'
        }
    }
}
