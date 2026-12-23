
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
                    docker build -t ${IMAGE_NAME}:latest ./sample-app
                '''
            }
        }

        stage('Test Application') {
            steps {
                sh '''
                    set -e

                    docker rm -f docbridge-test || true

                    docker run -d \
                        --name docbridge-test \
                        -p 18000:8000 \
                        ${IMAGE_NAME}:latest

                    for i in $(seq 1 15); do
                        if curl -fsS http://localhost:18000/health; then
                            echo "Application health check passed."
                            docker rm -f docbridge-test
                            exit 0
                        fi
                        sleep 2
                    done

                    docker logs docbridge-test
                    docker rm -f docbridge-test || true
                    exit 1
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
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

                    for i in $(seq 1 15); do
                        if curl -fsS http://localhost:8000/health; then
                            echo "Deployment successful!"
                            exit 0
                        fi
                        sleep 2
                    done

                    docker logs ${CONTAINER_NAME}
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
